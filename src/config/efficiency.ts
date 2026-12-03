import type {
  ClimateState,
  EfficiencyConfig,
  PassengerTier,
} from "@/engine/types";

/**
 * Calibration constants for a 2014–2018 Suzuki Ertiga 1.4L K14B 4-speed AT (91-octane).
 * Edit these values after real-world full-tank fill-ups to recalibrate estimates.
 *
 * IMPORTANT: the dashboard km/L reading is measured with the A/C on and 1-3 occupants, so those
 * conditions are the reference point. A penalty is a fraction taken off km/L compared with that
 * usual driving; a NEGATIVE value is a gain.
 *   - A/C on (the app always uses "high") and 1-3 occupants: 0, no adjustment.
 *   - A/C off: -0.10, about 10% better km/L.
 *   - 4+ occupants: 0.04, about 4% worse km/L.
 * The low and medium levels and the rear blower value are not used by the app; they are kept
 * only so the engine's tests stay valid.
 */
export const EFFICIENCY_CONFIG: EfficiencyConfig = {
  baseEfficiencyKmPerL: {
    local: 9.5,
    national: 10.3,
    bypass: 11.5,
    expressway: 13.0,
  },
  acPenalties: {
    off: -0.10,
    low: -0.05,
    medium: -0.02,
    high: 0,
  },
  rearBlowerPenalty: 0.03,
  passengerPenalties: {
    light: 0,
    heavy: 0.04,
  },
  safeAllowance: {
    contingencyMultiplier: 1.10,
    reserveFloorLiters: 1.0,
  },
  comparatorThresholds: {
    minPesoSavings: 5,
    maxEtaPenaltyMinutes: 15,
  },
} as const;

/**
 * Default cabin setting: A/C on (always treated as the highest setting), rear blower off.
 */
export const DEFAULT_CLIMATE_STATE: Readonly<ClimateState> = {
  acLevel: "high",
  rearBlower: false,
} as const;

/**
 * Default passenger load tier (1–3 occupants including driver).
 */
export const DEFAULT_PASSENGER_TIER: PassengerTier = "light";
