import {
  DEFAULT_CLIMATE_STATE,
  DEFAULT_PASSENGER_TIER,
} from "@/config/efficiency";
import { MAX_ROAD_MIX_PARTS, MIN_ROAD_MIX_PARTS } from "@/engine/roadMix";
import type {
  ACLevel,
  ClimateState,
  LegInput,
  PassengerTier,
  RoadShare,
  RoadType,
  TripInput,
} from "@/engine/types";
import { makeId } from "@/lib/id";

export const MIN_TRIP_LEGS = 1;
export const MAX_TRIP_LEGS = 10;

export type InheritableACLevel = ACLevel | "inherit";
export type InheritableRearBlower = "inherit" | "on" | "off";
export type InheritablePassengerTier = PassengerTier | "inherit";

/**
 * One road in a mixed-road leg. The share of the LAST part is never typed:
 * it is always whatever is left of 100%.
 */
export interface MixPartForm {
  roadType: RoadType;
  sharePercent: string;
}

/**
 * Raw string form representation of a single trip leg.
 * mix is null or undefined for a normal single-road leg.
 */
export interface LegFormValues {
  id: string;
  distanceKm: string;
  roadType: RoadType;
  mix?: MixPartForm[] | null;
  acOverride: InheritableACLevel;
  rearBlowerOverride: InheritableRearBlower;
  passengerOverride: InheritablePassengerTier;
}

/**
 * Raw string form state for the multi-leg trip estimator.
 */
export interface TripFormValues {
  legs: LegFormValues[];
  climate: ClimateState;
  passengerTier: PassengerTier;
  pricePerLiter: string;
  rebatePercent: string;
  literCap: string;
  pesoCap: string;
}

const ALL_ROAD_TYPES: readonly RoadType[] = [
  "local",
  "national",
  "bypass",
  "expressway",
];

/**
 * Creates a blank leg row defaulting to National highway and inherited trip overrides.
 */
export function createEmptyLegForm(id = "leg-0"): LegFormValues {
  return {
    id,
    distanceKm: "",
    roadType: "national",
    mix: null,
    acOverride: "inherit",
    rearBlowerOverride: "inherit",
    passengerOverride: "inherit",
  };
}

/**
 * Creates a fresh leg row with a unique client identifier when adding legs.
 */
export function createNewLegForm(): LegFormValues {
  return createEmptyLegForm(makeId());
}

/**
 * Creates initial empty-state form values without inventing a fuel price.
 */
export function createDefaultTripForm(): TripFormValues {
  return {
    legs: [createEmptyLegForm("leg-0")],
    climate: { ...DEFAULT_CLIMATE_STATE },
    passengerTier: DEFAULT_PASSENGER_TIER,
    pricePerLiter: "",
    rebatePercent: "0",
    literCap: "",
    pesoCap: "",
  };
}

/**
 * Parses a required numeric string. Normalizes commas to periods; blanks return NaN for engine validation.
 */
export function parseRequiredNumber(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return Number.NaN;
  }
  return Number(trimmed.replaceAll(",", "."));
}

/**
 * Parses an optional numeric string. Blanks return null; non-blanks parse with comma normalization.
 */
export function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return null;
  }
  return Number(trimmed.replaceAll(",", "."));
}

function cleanShare(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/**
 * The share (percent) left for the last road of a mix: 100 minus the typed shares.
 * NaN when any typed share is blank or invalid; negative when the typed shares exceed 100.
 */
export function mixRemainder(parts: readonly MixPartForm[]): number {
  if (parts.length === 0) {
    return Number.NaN;
  }
  let used = 0;
  for (let i = 0; i < parts.length - 1; i += 1) {
    used += parseRequiredNumber(parts[i].sharePercent);
  }
  return cleanShare(100 - used);
}

/**
 * First road type not already used, in the order local, national, bypass, expressway.
 */
export function firstUnusedRoadType(used: readonly RoadType[]): RoadType {
  return ALL_ROAD_TYPES.find((road) => !used.includes(road)) ?? "local";
}

/**
 * Switches a leg to mixed roads: its current road type at 50%, plus a second road for the rest.
 */
export function enableMix(leg: LegFormValues): LegFormValues {
  return {
    ...leg,
    mix: [
      { roadType: leg.roadType, sharePercent: "50" },
      { roadType: firstUnusedRoadType([leg.roadType]), sharePercent: "" },
    ],
  };
}

/**
 * Switches a leg back to a single road type (the first road of the mix).
 */
export function disableMix(leg: LegFormValues): LegFormValues {
  if (!leg.mix || leg.mix.length === 0) {
    return { ...leg, mix: null };
  }
  return { ...leg, roadType: leg.mix[0].roadType, mix: null };
}

/** Smallest share (percent of the leg) a newly added road may get. */
export const MIN_MIX_SHARE_PERCENT = 1;

/**
 * Why another road cannot be added right now, or null when it can.
 * The share left over is split equally between the current last road and the new road,
 * so at least twice the minimum share must be left.
 */
export function mixAddBlockedReason(
  parts: readonly MixPartForm[],
): string | null {
  if (parts.length >= MAX_ROAD_MIX_PARTS) {
    return "A leg can have at most " + MAX_ROAD_MIX_PARTS + " road types.";
  }

  const remainder = mixRemainder(parts);
  if (!Number.isFinite(remainder)) {
    return "Fill in the shares above first.";
  }
  if (remainder < MIN_MIX_SHARE_PERCENT * 2) {
    return "Not enough left to add another road. Lower a share above first.";
  }
  return null;
}

/**
 * Adds a road to the mix. Shares you already typed are never changed: the share left over is
 * split equally between the current last road and the new road (60 / 40 becomes 60 / 20 / 20,
 * 90 / 10 becomes 90 / 5 / 5). When there is not enough left (see mixAddBlockedReason),
 * the mix is returned unchanged.
 */
export function addMixPart(parts: readonly MixPartForm[]): MixPartForm[] {
  if (mixAddBlockedReason(parts) !== null) {
    return parts.map((part) => ({ ...part }));
  }

  const half = cleanShare(mixRemainder(parts) / 2);
  const lastIndex = parts.length - 1;

  const next = parts.map((part, i) =>
    i === lastIndex ? { ...part, sharePercent: String(half) } : { ...part },
  );
  next.push({
    roadType: firstUnusedRoadType(parts.map((part) => part.roadType)),
    sharePercent: "",
  });
  return next;
}

/**
 * Removes one road from the mix (never below the minimum).
 */
export function removeMixPart(
  parts: readonly MixPartForm[],
  index: number,
): MixPartForm[] {
  if (parts.length <= MIN_ROAD_MIX_PARTS) {
    return parts.map((part) => ({ ...part }));
  }
  return parts.filter((_, i) => i !== index).map((part) => ({ ...part }));
}

function dominantRoadType(shares: readonly RoadShare[]): RoadType {
  let best = shares[0];
  for (const share of shares) {
    if (
      Number.isFinite(share.sharePercent) &&
      (!Number.isFinite(best.sharePercent) ||
        share.sharePercent > best.sharePercent)
    ) {
      best = share;
    }
  }
  return best.roadType;
}

/**
 * Converts raw string leg rows into engine LegInput objects.
 */
export function formLegsToInput(legs: LegFormValues[]): LegInput[] {
  return legs.map((leg) => {
    const legInput: LegInput = {
      distanceKm: parseRequiredNumber(leg.distanceKm),
      roadType: leg.roadType,
    };

    if (leg.mix && leg.mix.length > 0) {
      const lastIndex = leg.mix.length - 1;
      const remainder = mixRemainder(leg.mix);
      const roadMix: RoadShare[] = leg.mix.map((part, i) => ({
        roadType: part.roadType,
        sharePercent:
          i === lastIndex ? remainder : parseRequiredNumber(part.sharePercent),
      }));
      legInput.roadMix = roadMix;
      legInput.roadType = dominantRoadType(roadMix);
    }

    const climateOverride: Partial<ClimateState> = {};
    if (leg.acOverride !== "inherit") {
      climateOverride.acLevel = leg.acOverride;
    }
    if (leg.rearBlowerOverride !== "inherit") {
      climateOverride.rearBlower = leg.rearBlowerOverride === "on";
    }
    if (
      climateOverride.acLevel !== undefined ||
      climateOverride.rearBlower !== undefined
    ) {
      legInput.climateOverride = climateOverride;
    }

    if (leg.passengerOverride !== "inherit") {
      legInput.passengerOverride = leg.passengerOverride;
    }

    return legInput;
  });
}

/**
 * Converts engine LegInput objects into raw string LegFormValues.
 */
export function legsToForm(legs: LegInput[]): LegFormValues[] {
  return legs.map((leg, idx) => ({
    id: `leg-${idx}`,
    distanceKm: String(leg.distanceKm),
    roadType: leg.roadType,
    mix:
      leg.roadMix && leg.roadMix.length > 0
        ? leg.roadMix.map((share) => ({
            roadType: share.roadType,
            sharePercent: String(share.sharePercent),
          }))
        : null,
    acOverride: leg.climateOverride?.acLevel ?? "inherit",
    rearBlowerOverride:
      leg.climateOverride?.rearBlower === undefined
        ? "inherit"
        : leg.climateOverride.rearBlower
          ? "on"
          : "off",
    passengerOverride: leg.passengerOverride ?? "inherit",
  }));
}

/**
 * Converts raw form values into a TripInput payload for the calculation engine.
 */
export function formToTripInput(form: TripFormValues): TripInput {
  return {
    legs: formLegsToInput(form.legs),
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

/**
 * Converts a validated TripInput back into raw string form values.
 */
export function tripInputToForm(trip: TripInput): TripFormValues {
  return {
    legs: legsToForm(trip.legs),
    climate: { ...trip.climate },
    passengerTier: trip.passengerTier,
    pricePerLiter: String(trip.economics.pricePerLiter),
    rebatePercent: String(trip.economics.rebatePercent),
    literCap:
      trip.economics.literCap !== undefined && trip.economics.literCap !== null
        ? String(trip.economics.literCap)
        : "",
    pesoCap:
      trip.economics.pesoCap !== undefined && trip.economics.pesoCap !== null
        ? String(trip.economics.pesoCap)
        : "",
  };
}

/**
 * Removes per-leg A/C and passenger overrides from a trip. The screen no longer offers them,
 * so a trip saved earlier with overrides must not keep applying them invisibly.
 */
export function withoutLegOverrides(trip: TripInput | null): TripInput | null {
  if (trip === null) {
    return null;
  }

  return {
    ...trip,
    legs: trip.legs.map((leg) => {
      const clean: LegInput = {
        distanceKm: leg.distanceKm,
        roadType: leg.roadType,
      };
      if (leg.roadMix !== undefined) {
        clean.roadMix = leg.roadMix;
      }
      return clean;
    }),
  };
}

/**
 * True for a leg that has not been filled in yet: no distance typed and not a mixed-road leg.
 */
export function isBlankLeg(leg: LegFormValues): boolean {
  return leg.distanceKm.trim() === "" && !(leg.mix && leg.mix.length > 0);
}

/**
 * Adds a saved preset's legs after the legs already on the page. Blank legs at the END of the
 * list (for example one you just added with + Add Leg) are used up first, so picking a preset
 * fills them instead of leaving blank legs behind. Returns null when the result would have
 * more than MAX_TRIP_LEGS legs. The legs it was given are not changed.
 */
export function appendPresetLegs(
  current: readonly LegFormValues[],
  presetLegs: readonly LegInput[],
): LegFormValues[] | null {
  let keep = current.length;
  while (keep > 0 && isBlankLeg(current[keep - 1])) {
    keep -= 1;
  }

  const added = legsToForm(Array.from(presetLegs)).map((leg) => ({
    ...leg,
    id: makeId(),
  }));
  if (keep + added.length > MAX_TRIP_LEGS) {
    return null;
  }

  return [...current.slice(0, keep).map((leg) => ({ ...leg })), ...added];
}
