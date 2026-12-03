import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import type {
  LegInput,
  RoadShare,
  RoadType,
  ValidationError,
} from "@/engine/types";

/** A mixed-road leg needs at least this many road types. */
export const MIN_ROAD_MIX_PARTS = 2;
/** A mixed-road leg allows at most this many road types. */
export const MAX_ROAD_MIX_PARTS = 3;
/** Shares must add up to 100 within this many percentage points. */
export const ROAD_MIX_SUM_TOLERANCE = 0.001;

const VALID_ROAD_TYPES: ReadonlySet<string> = new Set<RoadType>([
  "local",
  "national",
  "bypass",
  "expressway",
]);

/**
 * Base km/L of a leg before climate and passenger penalties.
 * Single-road legs use the configured base for their road type.
 * Mixed-road legs use the fuel-weighted (harmonic) average of the roads in the mix,
 * so that liters = distance / (base * (1 - penalties)) equals the sum of the liters used on each road.
 */
export function legBaseKmPerL(
  leg: Pick<LegInput, "roadType" | "roadMix">,
): number {
  const mix = leg.roadMix;
  if (!mix || mix.length === 0) {
    return EFFICIENCY_CONFIG.baseEfficiencyKmPerL[leg.roadType];
  }

  let totalShare = 0;
  let shareOverBase = 0;
  for (const share of mix) {
    totalShare += share.sharePercent;
    shareOverBase +=
      share.sharePercent /
      EFFICIENCY_CONFIG.baseEfficiencyKmPerL[share.roadType];
  }
  return totalShare / shareOverBase;
}

/**
 * Validates an optional roadMix value for one leg.
 * Returns undefined when no mix was given, null when invalid (errors are pushed), or the normalized shares.
 */
export function collectRoadMixErrors(
  value: unknown,
  prefix: string,
  errors: ValidationError[],
): RoadShare[] | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  const errorsBefore = errors.length;

  if (
    !Array.isArray(value) ||
    value.length < MIN_ROAD_MIX_PARTS ||
    value.length > MAX_ROAD_MIX_PARTS
  ) {
    errors.push({
      field: prefix,
      message: `A mixed-road leg needs ${MIN_ROAD_MIX_PARTS} to ${MAX_ROAD_MIX_PARTS} road types.`,
    });
    return null;
  }

  const shares: RoadShare[] = [];
  const seen = new Set<string>();
  let hasDuplicate = false;

  for (let i = 0; i < value.length; i += 1) {
    const itemPrefix = `${prefix}[${i}]`;
    const item: unknown = value[i];

    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      errors.push({
        field: itemPrefix,
        message: "Each road share must be an object.",
      });
      continue;
    }

    const rec = item as Record<string, unknown>;
    let itemValid = true;

    if (
      typeof rec.roadType !== "string" ||
      !VALID_ROAD_TYPES.has(rec.roadType)
    ) {
      errors.push({
        field: `${itemPrefix}.roadType`,
        message: "Road type must be local, national, bypass, or expressway.",
      });
      itemValid = false;
    } else if (seen.has(rec.roadType)) {
      hasDuplicate = true;
    } else {
      seen.add(rec.roadType);
    }

    if (
      typeof rec.sharePercent !== "number" ||
      !Number.isFinite(rec.sharePercent) ||
      rec.sharePercent <= 0
    ) {
      errors.push({
        field: `${itemPrefix}.sharePercent`,
        message: "Share must be a number greater than 0.",
      });
      itemValid = false;
    }

    if (itemValid) {
      shares.push({
        roadType: rec.roadType as RoadType,
        sharePercent: rec.sharePercent as number,
      });
    }
  }

  if (hasDuplicate) {
    errors.push({
      field: prefix,
      message: "Each road type can only be used once in a mix.",
    });
  }

  if (errors.length === errorsBefore) {
    const total = shares.reduce((sum, share) => sum + share.sharePercent, 0);
    if (Math.abs(total - 100) > ROAD_MIX_SUM_TOLERANCE) {
      errors.push({
        field: prefix,
        message: `Road shares must add up to 100% (currently ${Math.round(total * 100) / 100}%).`,
      });
    }
  }

  return errors.length === errorsBefore ? shares : null;
}
