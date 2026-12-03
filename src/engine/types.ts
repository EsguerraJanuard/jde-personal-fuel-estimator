/**
 * Road classification for Central Luzon driving segments.
 */
export type RoadType = "local" | "national" | "bypass" | "expressway";

/**
 * Air-conditioning thermostat levels for the Ertiga cabin.
 */
export type ACLevel = "off" | "low" | "medium" | "high";

/**
 * Passenger load tiers (driver included).
 * - light: 1–3 occupants
 * - heavy: 4+ occupants
 */
export type PassengerTier = "light" | "heavy";

/**
 * Route comparison recommendation verdict.
 */
export type Verdict = "GO" | "TOSS_UP";

/**
 * One road type and its share (percent of the leg's distance) inside a mixed-road leg.
 */
export interface RoadShare {
  roadType: RoadType;
  sharePercent: number;
}

/**
 * Baseline fuel economy (km/L) keyed by road type.
 */
export type BaseEfficiencyMap = Record<RoadType, number>;

/**
 * Additive fuel efficiency penalty fractions keyed by A/C thermostat level.
 */
export type ACPenaltyMap = Record<ACLevel, number>;

/**
 * Additive fuel efficiency penalty fractions keyed by passenger load tier.
 */
export type PassengerPenaltyMap = Record<PassengerTier, number>;

/**
 * Safe allowance buffer parameters: Safe Liters = Exact Liters * contingencyMultiplier + reserveFloorLiters.
 */
export interface SafeAllowanceConfig {
  readonly contingencyMultiplier: number;
  readonly reserveFloorLiters: number;
}

/**
 * Decision thresholds for comparing two alternative routes.
 */
export interface ComparatorThresholds {
  readonly minPesoSavings: number;
  readonly maxEtaPenaltyMinutes: number;
}

/**
 * Consolidated vehicle efficiency, penalty, buffer, and comparator configuration.
 */
export interface EfficiencyConfig {
  readonly baseEfficiencyKmPerL: Readonly<BaseEfficiencyMap>;
  readonly acPenalties: Readonly<ACPenaltyMap>;
  readonly rearBlowerPenalty: number;
  readonly passengerPenalties: Readonly<PassengerPenaltyMap>;
  readonly safeAllowance: SafeAllowanceConfig;
  readonly comparatorThresholds: ComparatorThresholds;
}

/**
 * Cabin air-conditioning configuration.
 */
export interface ClimateState {
  acLevel: ACLevel;
  rearBlower: boolean;
}

/**
 * Input specification for a single trip segment.
 * Distance is specified in kilometers only (decimals allowed).
 */
export interface LegInput {
  distanceKm: number;
  roadType: RoadType;
  /**
   * Optional mixed-road split (2 to 3 entries whose shares add up to 100).
   * When present it drives the calculation and roadType is only a fallback label.
   */
  roadMix?: RoadShare[];
  climateOverride?: Partial<ClimateState>;
  passengerOverride?: PassengerTier;
}

/**
 * Fuel pricing, cashback rebate, and optional budget/tank caps.
 */
export interface FuelEconomics {
  pricePerLiter: number;
  rebatePercent: number;
  literCap?: number | null;
  pesoCap?: number | null;
}

/**
 * Full input payload for estimating a multi-leg trip.
 * Trip-level climate and passengerTier act as defaults when a leg omits overrides.
 */
export interface TripInput {
  legs: LegInput[];
  climate: ClimateState;
  passengerTier: PassengerTier;
  economics: FuelEconomics;
  /** Dashboard km/L reading. Scales every road type; defaults to 10.3 when omitted. */
  baselineKmPerL?: number;
}

/**
 * Computed efficiency and consumption breakdown for a single leg.
 * All numeric outputs are rounded to 2 decimal places by the engine.
 */
export interface LegResult {
  legIndex: number;
  distanceKm: number;
  roadType: RoadType;
  roadMix?: RoadShare[];
  effectiveClimate: ClimateState;
  effectivePassengerTier: PassengerTier;
  baseKmPerL: number;
  totalPenaltyFraction: number;
  effectiveKmPerL: number;
  liters: number;
  rawCost: number;
  effectiveCost: number;
}

/**
 * Cap evaluation for either a liter limit or a peso budget.
 * Positive difference indicates surplus under cap; negative indicates deficit over cap.
 */
export interface CapCheck {
  capType: "liter" | "peso";
  capValue: number;
  actualValue: number;
  difference: number;
  isOver: boolean;
  isHardBlock: boolean;
}

/**
 * Complete trip fuel, cost, buffer, cap, and range output.
 * All numeric outputs are rounded to 2 decimal places by the engine.
 */
export interface TripResult {
  legs: LegResult[];
  totalDistanceKm: number;
  weightedAverageKmPerL: number;
  exactLiters: number;
  exactRawCost: number;
  exactEffectiveCost: number;
  safeLiters: number;
  safeRawCost: number;
  safeEffectiveCost: number;
  exactCapChecks: CapCheck[];
  safeCapChecks: CapCheck[];
  isHardBlocked: boolean;
  governingCapType: "liter" | "peso" | null;
  maxReachableKm: number | null;
  maxSafeReachableKm: number | null;
  warnings: string[];
}

/**
 * Route-specific segment list and estimated travel time for side-by-side comparison.
 */
export interface RouteInput {
  label?: string;
  legs: LegInput[];
  etaMinutes: number;
}

/**
 * Input payload for comparing two routes under shared economics, climate, and passenger defaults.
 */
export interface CompareInput {
  routeA: RouteInput;
  routeB: RouteInput;
  climate: ClimateState;
  passengerTier: PassengerTier;
  economics: FuelEconomics;
  /** Dashboard km/L reading. Scales every road type; defaults to 10.3 when omitted. */
  baselineKmPerL?: number;
}

/**
 * Side-by-side comparison verdict and underlying route metrics.
 */
export interface CompareResult {
  verdict: Verdict;
  recommendedRoute: "A" | "B" | null;
  reason: string;
  routeA: TripResult;
  routeB: TripResult;
  routeAEtaMinutes: number;
  routeBEtaMinutes: number;
  pesoSavings: number;
  etaDifferenceMinutes: number;
}

/**
 * Saved named route preset stored in localStorage.
 */
export interface Preset {
  schemaVersion: number;
  id: string;
  name: string;
  legs: LegInput[];
  createdAt: number;
}

/**
 * Versioned localStorage container for route presets.
 */
export interface PresetCollection {
  schemaVersion: number;
  presets: Preset[];
}

/**
 * Versioned localStorage payload for the latest trip inputs.
 * Results are always recomputed rather than persisted.
 */
export interface StoredTrip {
  schemaVersion: number;
  trip: TripInput;
}

/**
 * Field-level validation failure descriptor.
 */
export interface ValidationError {
  field: string;
  message: string;
}

/**
 * Discriminated union representing either validated/computed output or typed errors.
 */
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; errors: ValidationError[] };
