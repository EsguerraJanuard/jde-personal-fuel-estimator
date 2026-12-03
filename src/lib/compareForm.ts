import {
  DEFAULT_CLIMATE_STATE,
  DEFAULT_PASSENGER_TIER,
} from "@/config/efficiency";
import type {
  ClimateState,
  CompareInput,
  PassengerTier,
  RouteInput,
  TripInput,
} from "@/engine/types";
import {
  createEmptyLegForm,
  formLegsToInput,
  legsToForm,
  parseOptionalNumber,
  parseRequiredNumber,
  tripInputToForm,
  type LegFormValues,
} from "@/lib/tripForm";

export type RouteKey = "routeA" | "routeB";

export const ROUTE_LABEL_MAX = 30;

export const DEFAULT_ROUTE_LABELS: Record<RouteKey, string> = {
  routeA: "Route A",
  routeB: "Route B",
};

/**
 * Raw string form state for one route: optional label, legs and ETA in minutes.
 */
export interface RouteFormValues {
  label: string;
  legs: LegFormValues[];
  etaMinutes: string;
}

/**
 * Raw string form state for the compare page: two routes plus one shared set of settings.
 */
export interface CompareFormValues {
  routeA: RouteFormValues;
  routeB: RouteFormValues;
  climate: ClimateState;
  passengerTier: PassengerTier;
  pricePerLiter: string;
  rebatePercent: string;
  literCap: string;
  pesoCap: string;
}

function createEmptyRouteForm(): RouteFormValues {
  return {
    label: "",
    legs: [createEmptyLegForm("leg-0")],
    etaMinutes: "",
  };
}

/**
 * Creates initial empty-state compare form values without inventing a fuel price.
 */
export function createDefaultCompareForm(): CompareFormValues {
  return {
    routeA: createEmptyRouteForm(),
    routeB: createEmptyRouteForm(),
    climate: { ...DEFAULT_CLIMATE_STATE },
    passengerTier: DEFAULT_PASSENGER_TIER,
    pricePerLiter: "",
    rebatePercent: "0",
    literCap: "",
    pesoCap: "",
  };
}

/**
 * Prefills the shared settings (climate, passengers, price, rebate, caps) from the last stored trip.
 * Route legs and ETAs always start blank.
 */
export function createCompareFormFromTrip(
  trip: TripInput | null,
): CompareFormValues {
  const base = createDefaultCompareForm();
  if (trip === null) {
    return base;
  }

  const shared = tripInputToForm(trip);
  return {
    ...base,
    climate: shared.climate,
    passengerTier: shared.passengerTier,
    pricePerLiter: shared.pricePerLiter,
    rebatePercent: shared.rebatePercent,
    literCap: shared.literCap,
    pesoCap: shared.pesoCap,
  };
}

/**
 * Returns the trimmed label, or the default "Route A" / "Route B" when blank.
 */
export function displayRouteLabel(route: RouteKey, label: string): string {
  const trimmed = label.trim();
  return trimmed === "" ? DEFAULT_ROUTE_LABELS[route] : trimmed;
}

function routeFormToInput(route: RouteFormValues): RouteInput {
  const input: RouteInput = {
    legs: formLegsToInput(route.legs),
    etaMinutes: parseRequiredNumber(route.etaMinutes),
  };

  const label = route.label.trim();
  if (label !== "") {
    input.label = label;
  }

  return input;
}

/**
 * Converts raw form values into a CompareInput payload for the comparator.
 * Blank required fields become NaN (the engine reports them); blank caps become null; blank label is omitted.
 */
export function formToCompareInput(form: CompareFormValues): CompareInput {
  return {
    routeA: routeFormToInput(form.routeA),
    routeB: routeFormToInput(form.routeB),
    climate: { ...form.climate },
    passengerTier: form.passengerTier,
    economics: {
      pricePerLiter: parseRequiredNumber(form.pricePerLiter),
      rebatePercent: parseRequiredNumber(form.rebatePercent),
      literCap: parseOptionalNumber(form.literCap),
      pesoCap: parseOptionalNumber(form.pesoCap),
    },
  };
}

function routeInputToForm(route: RouteInput): RouteFormValues {
  return {
    label: route.label ?? "",
    legs: legsToForm(route.legs),
    etaMinutes: String(route.etaMinutes),
  };
}

/**
 * Converts a CompareInput back into raw string form values.
 */
export function compareInputToForm(input: CompareInput): CompareFormValues {
  const shared = tripInputToForm({
    legs: input.routeA.legs,
    climate: input.climate,
    passengerTier: input.passengerTier,
    economics: input.economics,
  });

  return {
    routeA: routeInputToForm(input.routeA),
    routeB: routeInputToForm(input.routeB),
    climate: shared.climate,
    passengerTier: shared.passengerTier,
    pricePerLiter: shared.pricePerLiter,
    rebatePercent: shared.rebatePercent,
    literCap: shared.literCap,
    pesoCap: shared.pesoCap,
  };
}
