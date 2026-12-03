import { BASELINE_KM_PER_L } from "@/config/dashboard";
import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import type {
  CapCheck,
  ClimateState,
  FuelEconomics,
  LegInput,
  LegResult,
  PassengerTier,
  Result,
  RoadType,
  TripInput,
  TripResult,
} from "@/engine/types";
import { legBaseKmPerL } from "@/engine/roadMix";
import { validateTripInput } from "@/engine/validators";

/**
 * Effective climate and passenger settings resolved for a single trip leg.
 */
export interface ResolvedLegSettings {
  climate: ClimateState;
  passengerTier: PassengerTier;
}

/**
 * Rounds a finite number to 2 decimal places using epsilon compensation for IEEE-754 float errors.
 */
export function round2(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const sign = value < 0 ? -1 : 1;
  const rounded =
    (sign * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Resolves effective climate and passenger tier for a leg by merging leg overrides over trip defaults.
 */
export function resolveLegSettings(
  leg: LegInput,
  defaultClimate: ClimateState,
  defaultPassengerTier: PassengerTier,
): ResolvedLegSettings {
  return {
    climate: {
      acLevel: leg.climateOverride?.acLevel ?? defaultClimate.acLevel,
      rearBlower: leg.climateOverride?.rearBlower ?? defaultClimate.rearBlower,
    },
    passengerTier: leg.passengerOverride ?? defaultPassengerTier,
  };
}

/**
 * Computes the additive penalty fraction for a resolved climate and passenger tier.
 * Rear blower penalty only applies when A/C is active (acLevel !== "off").
 */
export function calculatePenaltyFraction(
  climate: ClimateState,
  passengerTier: PassengerTier,
): number {
  const acPenalty = EFFICIENCY_CONFIG.acPenalties[climate.acLevel];
  const blowerPenalty =
    climate.rearBlower && climate.acLevel !== "off"
      ? EFFICIENCY_CONFIG.rearBlowerPenalty
      : 0;
  const passengerPenalty = EFFICIENCY_CONFIG.passengerPenalties[passengerTier];
  return acPenalty + blowerPenalty + passengerPenalty;
}

/**
 * Computes full-precision effective fuel efficiency (km/L) for a road type, climate, and passenger tier.
 */
export function effectiveKmPerL(
  roadType: RoadType,
  climate: ClimateState,
  passengerTier: PassengerTier,
): number {
  const baseKmPerL = EFFICIENCY_CONFIG.baseEfficiencyKmPerL[roadType];
  const penaltyFraction = calculatePenaltyFraction(climate, passengerTier);
  return baseKmPerL * (1 - penaltyFraction);
}

function evaluateCapChecks(
  liters: number,
  effectiveCost: number,
  economics: FuelEconomics,
  isAdvisory: boolean,
): CapCheck[] {
  const checks: CapCheck[] = [];

  if (economics.literCap !== undefined && economics.literCap !== null) {
    const capValue = round2(economics.literCap);
    const actualValue = round2(liters);
    const isOver = actualValue > capValue;
    checks.push({
      capType: "liter",
      capValue,
      actualValue,
      difference: round2(economics.literCap - liters),
      isOver,
      isHardBlock: isAdvisory ? false : isOver,
    });
  }

  if (economics.pesoCap !== undefined && economics.pesoCap !== null) {
    const capValue = round2(economics.pesoCap);
    const actualValue = round2(effectiveCost);
    const isOver = actualValue > capValue;
    checks.push({
      capType: "peso",
      capValue,
      actualValue,
      difference: round2(economics.pesoCap - effectiveCost),
      isOver,
      isHardBlock: isAdvisory ? false : isOver,
    });
  }

  return checks;
}

function resolveGoverningCap(
  economics: FuelEconomics,
  effectivePricePerLiter: number,
): {
  governingCapType: "liter" | "peso" | null;
  availableLiters: number | null;
} {
  const literCap = economics.literCap ?? null;
  const pesoCap = economics.pesoCap ?? null;
  const pesoAsLiters =
    pesoCap !== null ? pesoCap / effectivePricePerLiter : null;

  if (literCap !== null && pesoAsLiters !== null) {
    if (literCap <= pesoAsLiters) {
      return { governingCapType: "liter", availableLiters: literCap };
    }
    return { governingCapType: "peso", availableLiters: pesoAsLiters };
  }

  if (literCap !== null) {
    return { governingCapType: "liter", availableLiters: literCap };
  }

  if (pesoAsLiters !== null) {
    return { governingCapType: "peso", availableLiters: pesoAsLiters };
  }

  return { governingCapType: null, availableLiters: null };
}

function formatCapWarning(
  check: CapCheck,
  prefix: "Hard block" | "Advisory",
  subject: string,
): string {
  const overAmount = Math.abs(check.difference);
  if (check.capType === "liter") {
    const overSuffix =
      overAmount > 0 ? ` by ${overAmount.toFixed(2)} L` : "";
    return `${prefix}: ${subject} (${check.actualValue.toFixed(2)} L) exceeds the ${check.capValue.toFixed(2)} L cap${overSuffix}.`;
  }
  const overSuffix =
    overAmount > 0 ? ` by ₱${overAmount.toFixed(2)}` : "";
  return `${prefix}: ${subject} (₱${check.actualValue.toFixed(2)}) exceeds the ₱${check.capValue.toFixed(2)} budget cap${overSuffix}.`;
}

function buildWarnings(
  exactCapChecks: CapCheck[],
  safeCapChecks: CapCheck[],
  maxSafeReachableKm: number | null,
  totalDistanceKm: number,
  availableLiters: number | null,
): string[] {
  const warnings: string[] = [];

  for (const check of exactCapChecks) {
    if (check.isOver) {
      const subject =
        check.capType === "liter" ? "exact fuel" : "exact cost";
      warnings.push(formatCapWarning(check, "Hard block", subject));
    }
  }

  for (const check of safeCapChecks) {
    if (check.isOver) {
      const subject =
        check.capType === "liter"
          ? "safe fuel allowance"
          : "safe allowance cost";
      warnings.push(formatCapWarning(check, "Advisory", subject));
    }
  }

  if (maxSafeReachableKm !== null && maxSafeReachableKm < totalDistanceKm) {
    const reserveFloor = EFFICIENCY_CONFIG.safeAllowance.reserveFloorLiters;
    if (availableLiters !== null && availableLiters <= reserveFloor) {
      warnings.push(
        `Advisory: available fuel (${round2(availableLiters).toFixed(2)} L) does not exceed the ${reserveFloor.toFixed(2)} L reserve floor, leaving ${maxSafeReachableKm.toFixed(2)} km safe range.`,
      );
    } else {
      warnings.push(
        `Advisory: maximum safe reachable range (${maxSafeReachableKm.toFixed(2)} km) is shorter than trip distance (${totalDistanceKm.toFixed(2)} km).`,
      );
    }
  }

  return warnings;
}

/**
 * Validates and calculates multi-leg trip fuel consumption, safe allowance, costs, caps, and reachable range.
 * Intermediate math runs in full precision; all numeric output fields are rounded to 2 decimal places.
 * Never throws on invalid input.
 */
export function calculateTrip(input: TripInput): Result<TripResult> {
  const validated = validateTripInput(input);
  if (!validated.ok) {
    return validated;
  }

  const { legs, climate, passengerTier, economics, baselineKmPerL } =
    validated.data;
  const efficiencyScale =
    (baselineKmPerL ?? BASELINE_KM_PER_L) / BASELINE_KM_PER_L;
  const rebateFactor = 1 - economics.rebatePercent / 100;
  const effectivePricePerLiter = economics.pricePerLiter * rebateFactor;

  let totalDistanceKmUnrounded = 0;
  let exactLitersUnrounded = 0;
  const legResults: LegResult[] = [];

  for (let i = 0; i < legs.length; i += 1) {
    const leg = legs[i];
    const resolved = resolveLegSettings(leg, climate, passengerTier);
    const baseKmPerL = legBaseKmPerL(leg) * efficiencyScale;
    const penaltySum = calculatePenaltyFraction(
      resolved.climate,
      resolved.passengerTier,
    );
    const legEffectiveKmPerL = baseKmPerL * (1 - penaltySum);

    const legLiters = leg.distanceKm / legEffectiveKmPerL;
    const legRawCost = legLiters * economics.pricePerLiter;
    const legEffectiveCost = legRawCost * rebateFactor;

    totalDistanceKmUnrounded += leg.distanceKm;
    exactLitersUnrounded += legLiters;

    legResults.push({
      legIndex: i,
      distanceKm: round2(leg.distanceKm),
      roadType: leg.roadType,
      ...(leg.roadMix
        ? { roadMix: leg.roadMix.map((share) => ({ ...share })) }
        : {}),
      effectiveClimate: resolved.climate,
      effectivePassengerTier: resolved.passengerTier,
      baseKmPerL: round2(baseKmPerL),
      totalPenaltyFraction: round2(penaltySum),
      effectiveKmPerL: round2(legEffectiveKmPerL),
      liters: round2(legLiters),
      rawCost: round2(legRawCost),
      effectiveCost: round2(legEffectiveCost),
    });
  }

  const weightedAverageKmPerLUnrounded =
    totalDistanceKmUnrounded / exactLitersUnrounded;

  const exactRawCostUnrounded = exactLitersUnrounded * economics.pricePerLiter;
  const exactEffectiveCostUnrounded = exactRawCostUnrounded * rebateFactor;

  const { contingencyMultiplier, reserveFloorLiters } =
    EFFICIENCY_CONFIG.safeAllowance;
  const safeLitersUnrounded =
    exactLitersUnrounded * contingencyMultiplier + reserveFloorLiters;
  const safeRawCostUnrounded = safeLitersUnrounded * economics.pricePerLiter;
  const safeEffectiveCostUnrounded = safeRawCostUnrounded * rebateFactor;

  const exactCapChecks = evaluateCapChecks(
    exactLitersUnrounded,
    exactEffectiveCostUnrounded,
    economics,
    false,
  );
  const safeCapChecks = evaluateCapChecks(
    safeLitersUnrounded,
    safeEffectiveCostUnrounded,
    economics,
    true,
  );
  const isHardBlocked = exactCapChecks.some((check) => check.isHardBlock);

  const { governingCapType, availableLiters } = resolveGoverningCap(
    economics,
    effectivePricePerLiter,
  );

  let maxReachableKm: number | null = null;
  let maxSafeReachableKm: number | null = null;

  if (availableLiters !== null) {
    maxReachableKm = round2(availableLiters * weightedAverageKmPerLUnrounded);
    const safeUsableLiters = Math.max(
      0,
      (availableLiters - reserveFloorLiters) / contingencyMultiplier,
    );
    maxSafeReachableKm = round2(
      safeUsableLiters * weightedAverageKmPerLUnrounded,
    );
  }

  const totalDistanceKm = round2(totalDistanceKmUnrounded);
  const warnings = buildWarnings(
    exactCapChecks,
    safeCapChecks,
    maxSafeReachableKm,
    totalDistanceKm,
    availableLiters,
  );

  return {
    ok: true,
    data: {
      legs: legResults,
      totalDistanceKm,
      weightedAverageKmPerL: round2(weightedAverageKmPerLUnrounded),
      exactLiters: round2(exactLitersUnrounded),
      exactRawCost: round2(exactRawCostUnrounded),
      exactEffectiveCost: round2(exactEffectiveCostUnrounded),
      safeLiters: round2(safeLitersUnrounded),
      safeRawCost: round2(safeRawCostUnrounded),
      safeEffectiveCost: round2(safeEffectiveCostUnrounded),
      exactCapChecks,
      safeCapChecks,
      isHardBlocked,
      governingCapType,
      maxReachableKm,
      maxSafeReachableKm,
      warnings,
    },
  };
}
