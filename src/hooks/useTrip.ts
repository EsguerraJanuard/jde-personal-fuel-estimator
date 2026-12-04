"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { calculateTrip } from "@/engine/calculator";
import type {
  ClimateState,
  PassengerTier,
  Preset,
  TripInput,
  TripResult,
} from "@/engine/types";
import {
  mapValidationErrors,
  TRIP_INLINE_FIELD_PATTERN,
} from "@/lib/errorMap";
import { useEfficiency } from "@/hooks/useEfficiency";
import { fixedEconomics } from "@/lib/fuelPrice";
import {
  parseStoredTrip,
  readStoredTripRaw,
  saveStoredTrip,
  subscribeTripStorage,
} from "@/lib/storage";
import {
  appendPresetLegs,
  createDefaultTripForm,
  createNewLegForm,
  formToTripInput,
  legsToForm,
  MAX_TRIP_LEGS,
  MIN_TRIP_LEGS,
  tripInputToForm,
  withoutLegOverrides,
  type LegFormValues,
  type TripFormValues,
} from "@/lib/tripForm";

const FUEL_PRICE_MISSING =
  "Set today's fuel price first (the box at the top of the page).";

function getServerRawSnapshot(): string | null {
  return null;
}

export interface UseTripState {
  form: TripFormValues;
  result: TripResult | null;
  isResultStale: boolean;
  errorsByField: Record<string, string>;
  unmappedErrors: string[];
  addLeg: () => void;
  removeLeg: (index: number) => void;
  updateLeg: (index: number, patch: Partial<LegFormValues>) => void;
  setClimate: (climate: ClimateState) => void;
  setPassengerTier: (tier: PassengerTier) => void;
  loadFromPreset: (preset: Preset) => void;
  addPresetLegs: (preset: Preset) => boolean;
  calculate: () => boolean;
}

/**
 * Manages the multi-leg trip form. The fuel price and cashback come from outside (the remembered
 * pump price), so the result is always recomputed with the current price and updates the moment
 * the price changes.
 */
export function useTrip(pricePerLiter: number | null): UseTripState {
  const { baselineKmPerL } = useEfficiency();
  const storedRaw = useSyncExternalStore(
    subscribeTripStorage,
    readStoredTripRaw,
    getServerRawSnapshot,
  );

  const savedTrip = useMemo(
    () => withoutLegOverrides(parseStoredTrip(storedRaw)),
    [storedRaw],
  );

  const [draft, setDraft] = useState<TripFormValues | null>(null);
  const [submittedTrip, setSubmittedTrip] = useState<TripInput | null>(null);
  const [isResultStale, setIsResultStale] = useState(false);
  const [errorsByField, setErrorsByField] = useState<Record<string, string>>(
    {},
  );
  const [unmappedErrors, setUnmappedErrors] = useState<string[]>([]);

  const baseForm = useMemo(
    () => (savedTrip ? tripInputToForm(savedTrip) : createDefaultTripForm()),
    [savedTrip],
  );

  const form = draft ?? baseForm;
  const activeTrip = submittedTrip ?? savedTrip;

  const result = useMemo<TripResult | null>(() => {
    if (activeTrip === null || pricePerLiter === null) {
      return null;
    }
    const computed = calculateTrip({
      ...activeTrip,
      economics: fixedEconomics(pricePerLiter),
      baselineKmPerL,
    });
    return computed.ok ? computed.data : null;
  }, [activeTrip, pricePerLiter, baselineKmPerL]);

  const updateForm = useCallback(
    (updater: (current: TripFormValues) => TripFormValues) => {
      setDraft((prev) => updater(prev ?? baseForm));
      setIsResultStale(true);
    },
    [baseForm],
  );

  const clearFieldError = useCallback((fieldPath: string) => {
    setErrorsByField((prev) => {
      if (!(fieldPath in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[fieldPath];
      return next;
    });
  }, []);

  const addLeg = useCallback(() => {
    updateForm((current) => {
      if (current.legs.length >= MAX_TRIP_LEGS) {
        return current;
      }
      return {
        ...current,
        legs: [...current.legs, createNewLegForm()],
      };
    });
  }, [updateForm]);

  const removeLeg = useCallback(
    (index: number) => {
      updateForm((current) => {
        if (current.legs.length <= MIN_TRIP_LEGS) {
          return current;
        }
        return {
          ...current,
          legs: current.legs.filter((_, idx) => idx !== index),
        };
      });
      setErrorsByField({});
    },
    [updateForm],
  );

  const updateLeg = useCallback(
    (index: number, patch: Partial<LegFormValues>) => {
      updateForm((current) => ({
        ...current,
        legs: current.legs.map((leg, idx) =>
          idx === index ? { ...leg, ...patch } : leg,
        ),
      }));

      if ("mix" in patch) {
        setErrorsByField({});
      }
      if ("distanceKm" in patch) {
        clearFieldError(`legs[${index}].distanceKm`);
      }
      if ("roadType" in patch) {
        clearFieldError(`legs[${index}].roadType`);
      }
      if ("acOverride" in patch) {
        clearFieldError(`legs[${index}].climateOverride.acLevel`);
        clearFieldError(`legs[${index}]`);
      }
      if ("rearBlowerOverride" in patch) {
        clearFieldError(`legs[${index}].climateOverride.rearBlower`);
        clearFieldError(`legs[${index}]`);
      }
      if ("passengerOverride" in patch) {
        clearFieldError(`legs[${index}].passengerOverride`);
        clearFieldError(`legs[${index}]`);
      }
    },
    [clearFieldError, updateForm],
  );

  const setClimate = useCallback(
    (climate: ClimateState) => {
      updateForm((current) => ({ ...current, climate }));
    },
    [updateForm],
  );

  const setPassengerTier = useCallback(
    (passengerTier: PassengerTier) => {
      updateForm((current) => ({ ...current, passengerTier }));
    },
    [updateForm],
  );

  const loadFromPreset = useCallback(
    (preset: Preset) => {
      updateForm((current) => ({
        ...current,
        legs: legsToForm(preset.legs),
      }));
      setErrorsByField({});
      setUnmappedErrors([]);
    },
    [updateForm],
  );

  const addPresetLegs = useCallback(
    (preset: Preset): boolean => {
      const next = appendPresetLegs(form.legs, preset.legs);
      if (next === null) {
        return false;
      }
      updateForm((current) => ({ ...current, legs: next }));
      setErrorsByField({});
      setUnmappedErrors([]);
      return true;
    },
    [form.legs, updateForm],
  );

  const calculate = useCallback((): boolean => {
    if (pricePerLiter === null) {
      setErrorsByField({});
      setUnmappedErrors([FUEL_PRICE_MISSING]);
      return false;
    }

    const tripInput: TripInput = {
      ...formToTripInput(form),
      economics: fixedEconomics(pricePerLiter),
      baselineKmPerL,
    };
    const computed = calculateTrip(tripInput);

    if (!computed.ok) {
      const mapped = mapValidationErrors(
        computed.errors,
        TRIP_INLINE_FIELD_PATTERN,
      );
      setErrorsByField(mapped.errorsByField);
      setUnmappedErrors(mapped.unmappedErrors);
      return false;
    }

    setErrorsByField({});
    setUnmappedErrors([]);
    setSubmittedTrip(tripInput);
    setIsResultStale(false);
    saveStoredTrip(tripInput);
    return true;
  }, [form, pricePerLiter, baselineKmPerL]);

  return {
    form,
    result,
    isResultStale,
    errorsByField,
    unmappedErrors,
    addLeg,
    removeLeg,
    updateLeg,
    setClimate,
    setPassengerTier,
    loadFromPreset,
    addPresetLegs,
    calculate,
  };
}
