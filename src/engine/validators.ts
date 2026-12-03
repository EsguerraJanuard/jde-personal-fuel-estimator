import {
  MAX_DASHBOARD_KM_PER_L,
  MIN_DASHBOARD_KM_PER_L,
} from "@/config/dashboard";
import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import { collectRoadMixErrors } from "@/engine/roadMix";
import type {
  ACLevel,
  ClimateState,
  CompareInput,
  FuelEconomics,
  LegInput,
  PassengerTier,
  Result,
  RoadType,
  RouteInput,
  TripInput,
  ValidationError,
} from "@/engine/types";

const VALID_ROAD_TYPES: ReadonlySet<string> = new Set<RoadType>([
  "local",
  "national",
  "bypass",
  "expressway",
]);

const VALID_AC_LEVELS: ReadonlySet<string> = new Set<ACLevel>([
  "off",
  "low",
  "medium",
  "high",
]);

const VALID_PASSENGER_TIERS: ReadonlySet<string> = new Set<PassengerTier>([
  "light",
  "heavy",
]);

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function isFinitePositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isRoadType(value: unknown): value is RoadType {
  return typeof value === "string" && VALID_ROAD_TYPES.has(value);
}

function isACLevel(value: unknown): value is ACLevel {
  return typeof value === "string" && VALID_AC_LEVELS.has(value);
}

function isPassengerTier(value: unknown): value is PassengerTier {
  return typeof value === "string" && VALID_PASSENGER_TIERS.has(value);
}

function collectClimateErrors(
  climate: unknown,
  prefix: string,
  errors: ValidationError[],
): ClimateState | null {
  const rec = asRecord(climate);
  if (!rec) {
    errors.push({ field: prefix, message: "Climate state must be an object." });
    return null;
  }

  let valid = true;
  if (!isACLevel(rec.acLevel)) {
    errors.push({
      field: `${prefix}.acLevel`,
      message: "A/C level must be off, low, medium, or high.",
    });
    valid = false;
  }

  if (typeof rec.rearBlower !== "boolean") {
    errors.push({
      field: `${prefix}.rearBlower`,
      message: "Rear blower must be a boolean.",
    });
    valid = false;
  }

  return valid
    ? { acLevel: rec.acLevel as ACLevel, rearBlower: rec.rearBlower as boolean }
    : null;
}

function collectClimateOverrideErrors(
  override: unknown,
  prefix: string,
  errors: ValidationError[],
): Partial<ClimateState> | undefined {
  if (override === undefined) {
    return undefined;
  }

  const rec = asRecord(override);
  if (!rec) {
    errors.push({
      field: prefix,
      message: "Climate override must be an object when provided.",
    });
    return undefined;
  }

  const normalized: Partial<ClimateState> = {};

  if (rec.acLevel !== undefined) {
    if (!isACLevel(rec.acLevel)) {
      errors.push({
        field: `${prefix}.acLevel`,
        message: "A/C level override must be off, low, medium, or high.",
      });
    } else {
      normalized.acLevel = rec.acLevel;
    }
  }

  if (rec.rearBlower !== undefined) {
    if (typeof rec.rearBlower !== "boolean") {
      errors.push({
        field: `${prefix}.rearBlower`,
        message: "Rear blower override must be a boolean.",
      });
    } else {
      normalized.rearBlower = rec.rearBlower;
    }
  }

  return normalized;
}

function collectEconomicsErrors(
  economics: unknown,
  prefix: string,
  errors: ValidationError[],
): FuelEconomics | null {
  const rec = asRecord(economics);
  if (!rec) {
    errors.push({
      field: prefix,
      message: "Fuel economics must be an object.",
    });
    return null;
  }

  let valid = true;

  if (!isFinitePositive(rec.pricePerLiter)) {
    errors.push({
      field: `${prefix}.pricePerLiter`,
      message: "Fuel price per liter must be a finite number greater than 0.",
    });
    valid = false;
  }

  if (
    !isFiniteNonNegative(rec.rebatePercent) ||
    rec.rebatePercent >= 100
  ) {
    errors.push({
      field: `${prefix}.rebatePercent`,
      message: "Rebate percent must be at least 0 and less than 100.",
    });
    valid = false;
  }

  if (rec.literCap !== undefined && rec.literCap !== null) {
    if (!isFinitePositive(rec.literCap)) {
      errors.push({
        field: `${prefix}.literCap`,
        message: "Liter cap must be a finite number greater than 0 when set.",
      });
      valid = false;
    }
  }

  if (rec.pesoCap !== undefined && rec.pesoCap !== null) {
    if (!isFinitePositive(rec.pesoCap)) {
      errors.push({
        field: `${prefix}.pesoCap`,
        message: "Peso cap must be a finite number greater than 0 when set.",
      });
      valid = false;
    }
  }

  if (!valid) {
    return null;
  }

  return {
    pricePerLiter: rec.pricePerLiter as number,
    rebatePercent: rec.rebatePercent as number,
    literCap: rec.literCap === undefined ? null : (rec.literCap as number | null),
    pesoCap: rec.pesoCap === undefined ? null : (rec.pesoCap as number | null),
  };
}

function collectLegsErrors(
  legs: unknown,
  prefix: string,
  defaultClimate: ClimateState | null,
  defaultPassengerTier: PassengerTier | null,
  errors: ValidationError[],
): LegInput[] | null {
  if (!Array.isArray(legs) || legs.length === 0) {
    errors.push({
      field: prefix,
      message: "At least one trip leg is required.",
    });
    return null;
  }

  const normalizedLegs: LegInput[] = [];

  for (let i = 0; i < legs.length; i += 1) {
    const legPrefix = `${prefix}[${i}]`;
    const rec = asRecord(legs[i]);

    if (!rec) {
      errors.push({
        field: legPrefix,
        message: "Trip leg must be an object.",
      });
      continue;
    }

    let legValid = true;

    if (!isFinitePositive(rec.distanceKm)) {
      errors.push({
        field: `${legPrefix}.distanceKm`,
        message: "Leg distance must be a finite number greater than 0 km.",
      });
      legValid = false;
    }

    if (!isRoadType(rec.roadType)) {
      errors.push({
        field: `${legPrefix}.roadType`,
        message: "Road type must be local, national, bypass, or expressway.",
      });
      legValid = false;
    }

    const roadMix = collectRoadMixErrors(
      rec.roadMix,
      `${legPrefix}.roadMix`,
      errors,
    );
    if (roadMix === null) {
      legValid = false;
    }

    const climateOverride = collectClimateOverrideErrors(
      rec.climateOverride,
      `${legPrefix}.climateOverride`,
      errors,
    );

    if (
      rec.passengerOverride !== undefined &&
      !isPassengerTier(rec.passengerOverride)
    ) {
      errors.push({
        field: `${legPrefix}.passengerOverride`,
        message: "Passenger override must be light or heavy.",
      });
      legValid = false;
    }

    if (!legValid || !isRoadType(rec.roadType)) {
      continue;
    }

    // Verify resolved efficiency remains positive even if config constants are customized.
    if (defaultClimate && defaultPassengerTier) {
      const effectiveAc = climateOverride?.acLevel ?? defaultClimate.acLevel;
      const effectiveBlower =
        climateOverride?.rearBlower ?? defaultClimate.rearBlower;
      const effectivePassenger =
        (rec.passengerOverride as PassengerTier | undefined) ??
        defaultPassengerTier;

      const penaltySum =
        EFFICIENCY_CONFIG.acPenalties[effectiveAc] +
        (effectiveBlower ? EFFICIENCY_CONFIG.rearBlowerPenalty : 0) +
        EFFICIENCY_CONFIG.passengerPenalties[effectivePassenger];

      const baseKmPerL = EFFICIENCY_CONFIG.baseEfficiencyKmPerL[rec.roadType];
      if (!(baseKmPerL > 0) || penaltySum >= 1) {
        errors.push({
          field: legPrefix,
          message:
            "Combined efficiency penalties must leave effective km/L greater than 0.",
        });
        continue;
      }
    }

    const normalizedLeg: LegInput = {
      distanceKm: rec.distanceKm as number,
      roadType: rec.roadType,
    };
    if (climateOverride !== undefined) {
      normalizedLeg.climateOverride = climateOverride;
    }
    if (roadMix !== undefined && roadMix !== null) {
      normalizedLeg.roadMix = roadMix;
    }
    if (rec.passengerOverride !== undefined) {
      normalizedLeg.passengerOverride = rec.passengerOverride as PassengerTier;
    }

    normalizedLegs.push(normalizedLeg);
  }

  return errors.length === 0 ? normalizedLegs : null;
}

function collectRouteErrors(
  route: unknown,
  prefix: string,
  defaultClimate: ClimateState | null,
  defaultPassengerTier: PassengerTier | null,
  errors: ValidationError[],
): RouteInput | null {
  const rec = asRecord(route);
  if (!rec) {
    errors.push({
      field: prefix,
      message: "Route must be an object.",
    });
    return null;
  }

  if (!isFiniteNonNegative(rec.etaMinutes)) {
    errors.push({
      field: `${prefix}.etaMinutes`,
      message: "ETA minutes must be a finite number of 0 or greater.",
    });
  }

  if (rec.label !== undefined && typeof rec.label !== "string") {
    errors.push({
      field: `${prefix}.label`,
      message: "Route label must be a string when provided.",
    });
  }

  const legs = collectLegsErrors(
    rec.legs,
    `${prefix}.legs`,
    defaultClimate,
    defaultPassengerTier,
    errors,
  );

  if (!legs || !isFiniteNonNegative(rec.etaMinutes)) {
    return null;
  }

  const normalizedRoute: RouteInput = {
    legs,
    etaMinutes: rec.etaMinutes,
  };
  if (typeof rec.label === "string") {
    normalizedRoute.label = rec.label;
  }
  return normalizedRoute;
}

/**
 * Validates a multi-leg trip input payload without throwing.
 * Returns normalized clean data on success or typed field errors on failure.
 */
function validateTripCore(input: TripInput): Result<TripInput> {
  const errors: ValidationError[] = [];
  const rec = asRecord(input);

  if (!rec) {
    return {
      ok: false,
      errors: [{ field: "trip", message: "Trip input must be an object." }],
    };
  }

  const climate = collectClimateErrors(rec.climate, "climate", errors);

  let passengerTier: PassengerTier | null = null;
  if (!isPassengerTier(rec.passengerTier)) {
    errors.push({
      field: "passengerTier",
      message: "Passenger tier must be light or heavy.",
    });
  } else {
    passengerTier = rec.passengerTier;
  }

  const economics = collectEconomicsErrors(rec.economics, "economics", errors);
  const legs = collectLegsErrors(
    rec.legs,
    "legs",
    climate,
    passengerTier,
    errors,
  );

  if (errors.length > 0 || !climate || !passengerTier || !economics || !legs) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      legs,
      climate,
      passengerTier,
      economics,
    },
  };
}

/**
 * Validates a two-route comparison input payload without throwing.
 * Returns normalized clean data on success or typed field errors on failure.
 */
function validateCompareCore(
  input: CompareInput,
): Result<CompareInput> {
  const errors: ValidationError[] = [];
  const rec = asRecord(input);

  if (!rec) {
    return {
      ok: false,
      errors: [
        { field: "compare", message: "Compare input must be an object." },
      ],
    };
  }

  const climate = collectClimateErrors(rec.climate, "climate", errors);

  let passengerTier: PassengerTier | null = null;
  if (!isPassengerTier(rec.passengerTier)) {
    errors.push({
      field: "passengerTier",
      message: "Passenger tier must be light or heavy.",
    });
  } else {
    passengerTier = rec.passengerTier;
  }

  const economics = collectEconomicsErrors(rec.economics, "economics", errors);
  const routeA = collectRouteErrors(
    rec.routeA,
    "routeA",
    climate,
    passengerTier,
    errors,
  );
  const routeB = collectRouteErrors(
    rec.routeB,
    "routeB",
    climate,
    passengerTier,
    errors,
  );

  if (
    errors.length > 0 ||
    !climate ||
    !passengerTier ||
    !economics ||
    !routeA ||
    !routeB
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      routeA,
      routeB,
      climate,
      passengerTier,
      economics,
    },
  };
}

const BASELINE_RANGE_MESSAGE = `Dashboard km/L must be between ${MIN_DASHBOARD_KM_PER_L} and ${MAX_DASHBOARD_KM_PER_L}.`;

function collectBaselineErrors(
  value: unknown,
  errors: ValidationError[],
): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < MIN_DASHBOARD_KM_PER_L ||
    value > MAX_DASHBOARD_KM_PER_L
  ) {
    errors.push({ field: "baselineKmPerL", message: BASELINE_RANGE_MESSAGE });
    return undefined;
  }

  return value;
}

function withBaseline<T extends { baselineKmPerL?: number }>(
  input: unknown,
  core: Result<T>,
): Result<T> {
  const rec = asRecord(input);
  const baselineErrors: ValidationError[] = [];
  const baselineKmPerL = collectBaselineErrors(
    rec?.baselineKmPerL,
    baselineErrors,
  );

  if (!core.ok) {
    return baselineErrors.length > 0
      ? { ok: false, errors: [...core.errors, ...baselineErrors] }
      : core;
  }

  if (baselineErrors.length > 0) {
    return { ok: false, errors: baselineErrors };
  }

  return baselineKmPerL === undefined
    ? core
    : { ok: true, data: { ...core.data, baselineKmPerL } };
}

/**
 * Validates a multi-leg trip input payload without throwing.
 * Also validates the optional dashboard km/L reading (baselineKmPerL).
 */
export function validateTripInput(input: TripInput): Result<TripInput> {
  return withBaseline(input, validateTripCore(input));
}

/**
 * Validates a two-route comparison input payload without throwing.
 * Also validates the optional dashboard km/L reading (baselineKmPerL).
 */
export function validateCompareInput(
  input: CompareInput,
): Result<CompareInput> {
  return withBaseline(input, validateCompareCore(input));
}
