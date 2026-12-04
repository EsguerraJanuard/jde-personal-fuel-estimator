"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { compareRoutes } from "@/engine/comparator";
import type {
  ClimateState,
  CompareInput,
  CompareResult,
  PassengerTier,
  Preset,
} from "@/engine/types";
import {
  createCompareFormFromTrip,
  displayRouteLabel,
  formToCompareInput,
  type CompareFormValues,
  type RouteFormValues,
  type RouteKey,
} from "@/lib/compareForm";
import {
  COMPARE_INLINE_FIELD_PATTERN,
  mapValidationErrors,
} from "@/lib/errorMap";
import { useEfficiency } from "@/hooks/useEfficiency";
import { fixedEconomics } from "@/lib/fuelPrice";
import {
  parseStoredTrip,
  readStoredTripRaw,
  subscribeTripStorage,
} from "@/lib/storage";
import {
  appendPresetLegs,
  createNewLegForm,
  legsToForm,
  MAX_TRIP_LEGS,
  MIN_TRIP_LEGS,
  type LegFormValues,
} from "@/lib/tripForm";

const FUEL_PRICE_MISSING =
  "Set today's fuel price first (the box at the top of the page).";

function getServerRawSnapshot(): string | null {
  return null;
}

/**
 * Comparison result plus the route labels as they were when it was calculated.
 */
export interface CompareOutcome {
  result: CompareResult;
  labelA: string;
  labelB: string;
}

interface SubmittedCompare {
  input: CompareInput;
  labelA: string;
  labelB: string;
}

export interface UseCompareState {
  form: CompareFormValues;
  outcome: CompareOutcome | null;
  isResultStale: boolean;
  errorsByField: Record<string, string>;
  unmappedErrors: string[];
  addLeg: (route: RouteKey) => void;
  removeLeg: (route: RouteKey, index: number) => void;
  updateLeg: (
    route: RouteKey,
    index: number,
    patch: Partial<LegFormValues>,
  ) => void;
  setRouteLabel: (route: RouteKey, value: string) => void;
  setRouteEta: (route: RouteKey, value: string) => void;
  setClimate: (climate: ClimateState) => void;
  setPassengerTier: (tier: PassengerTier) => void;
  loadLegsIntoRoute: (route: RouteKey, preset: Preset) => void;
  addPresetLegsToRoute: (route: RouteKey, preset: Preset) => boolean;
  calculate: () => boolean;
}

/**
 * Manages the two-route compare form. Passengers and A/C prefill from the last stored trip (read only).
 * The fuel price and cashback come from outside, so the verdict is always recomputed with the
 * current price. Compare state itself is kept in memory only.
 */
export function useCompare(pricePerLiter: number | null): UseCompareState {
  const { baselineKmPerL } = useEfficiency();
  const storedRaw = useSyncExternalStore(
    subscribeTripStorage,
    readStoredTripRaw,
    getServerRawSnapshot,
  );

  const savedTrip = useMemo(() => parseStoredTrip(storedRaw), [storedRaw]);
  const baseForm = useMemo(
    () => createCompareFormFromTrip(savedTrip),
    [savedTrip],
  );

  const [draft, setDraft] = useState<CompareFormValues | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedCompare | null>(null);
  const [isResultStale, setIsResultStale] = useState(false);
  const [errorsByField, setErrorsByField] = useState<Record<string, string>>(
    {},
  );
  const [unmappedErrors, setUnmappedErrors] = useState<string[]>([]);

  const form = draft ?? baseForm;

  const outcome = useMemo<CompareOutcome | null>(() => {
    if (submitted === null || pricePerLiter === null) {
      return null;
    }
    const computed = compareRoutes({
      ...submitted.input,
      economics: fixedEconomics(pricePerLiter),
      baselineKmPerL,
    });
    return computed.ok
      ? {
          result: computed.data,
          labelA: submitted.labelA,
          labelB: submitted.labelB,
        }
      : null;
  }, [submitted, pricePerLiter, baselineKmPerL]);

  const updateForm = useCallback(
    (updater: (current: CompareFormValues) => CompareFormValues) => {
      setDraft((prev) => updater(prev ?? baseForm));
      setIsResultStale(true);
    },
    [baseForm],
  );

  const updateRoute = useCallback(
    (route: RouteKey, updater: (current: RouteFormValues) => RouteFormValues) => {
      updateForm((current) =>
        route === "routeA"
          ? { ...current, routeA: updater(current.routeA) }
          : { ...current, routeB: updater(current.routeB) },
      );
    },
    [updateForm],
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

  const addLeg = useCallback(
    (route: RouteKey) => {
      updateRoute(route, (current) => {
        if (current.legs.length >= MAX_TRIP_LEGS) {
          return current;
        }
        return { ...current, legs: [...current.legs, createNewLegForm()] };
      });
    },
    [updateRoute],
  );

  const removeLeg = useCallback(
    (route: RouteKey, index: number) => {
      updateRoute(route, (current) => {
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
    [updateRoute],
  );

  const updateLeg = useCallback(
    (route: RouteKey, index: number, patch: Partial<LegFormValues>) => {
      updateRoute(route, (current) => ({
        ...current,
        legs: current.legs.map((leg, idx) =>
          idx === index ? { ...leg, ...patch } : leg,
        ),
      }));

      const prefix = `${route}.legs[${index}]`;
      if ("mix" in patch) {
        setErrorsByField({});
      }
      if ("distanceKm" in patch) {
        clearFieldError(`${prefix}.distanceKm`);
      }
      if ("roadType" in patch) {
        clearFieldError(`${prefix}.roadType`);
      }
      if ("acOverride" in patch) {
        clearFieldError(`${prefix}.climateOverride.acLevel`);
        clearFieldError(prefix);
      }
      if ("rearBlowerOverride" in patch) {
        clearFieldError(`${prefix}.climateOverride.rearBlower`);
        clearFieldError(prefix);
      }
      if ("passengerOverride" in patch) {
        clearFieldError(`${prefix}.passengerOverride`);
        clearFieldError(prefix);
      }
    },
    [clearFieldError, updateRoute],
  );

  const setRouteLabel = useCallback(
    (route: RouteKey, value: string) => {
      updateRoute(route, (current) => ({ ...current, label: value }));
      clearFieldError(`${route}.label`);
    },
    [clearFieldError, updateRoute],
  );

  const setRouteEta = useCallback(
    (route: RouteKey, value: string) => {
      updateRoute(route, (current) => ({ ...current, etaMinutes: value }));
      clearFieldError(`${route}.etaMinutes`);
    },
    [clearFieldError, updateRoute],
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

  const loadLegsIntoRoute = useCallback(
    (route: RouteKey, preset: Preset) => {
      updateRoute(route, (current) => ({
        ...current,
        legs: legsToForm(preset.legs),
      }));
      setErrorsByField({});
      setUnmappedErrors([]);
    },
    [updateRoute],
  );

  const addPresetLegsToRoute = useCallback(
    (route: RouteKey, preset: Preset): boolean => {
      const next = appendPresetLegs(form[route].legs, preset.legs);
      if (next === null) {
        return false;
      }
      updateRoute(route, (current) => ({ ...current, legs: next }));
      setErrorsByField({});
      setUnmappedErrors([]);
      return true;
    },
    [form, updateRoute],
  );

  const calculate = useCallback((): boolean => {
    if (pricePerLiter === null) {
      setErrorsByField({});
      setUnmappedErrors([FUEL_PRICE_MISSING]);
      return false;
    }

    const input: CompareInput = {
      ...formToCompareInput(form),
      economics: fixedEconomics(pricePerLiter),
      baselineKmPerL,
    };
    const computed = compareRoutes(input);

    if (!computed.ok) {
      const mapped = mapValidationErrors(
        computed.errors,
        COMPARE_INLINE_FIELD_PATTERN,
      );
      setErrorsByField(mapped.errorsByField);
      setUnmappedErrors(mapped.unmappedErrors);
      return false;
    }

    setErrorsByField({});
    setUnmappedErrors([]);
    setSubmitted({
      input,
      labelA: displayRouteLabel("routeA", form.routeA.label),
      labelB: displayRouteLabel("routeB", form.routeB.label),
    });
    setIsResultStale(false);
    return true;
  }, [form, pricePerLiter, baselineKmPerL]);

  return {
    form,
    outcome,
    isResultStale,
    errorsByField,
    unmappedErrors,
    addLeg,
    removeLeg,
    updateLeg,
    setRouteLabel,
    setRouteEta,
    setClimate,
    setPassengerTier,
    loadLegsIntoRoute,
    addPresetLegsToRoute,
    calculate,
  };
}
