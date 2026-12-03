import type { LegInput, Preset, Result, TripInput } from "@/engine/types";
import { validateTripInput } from "@/engine/validators";
import { STORAGE_SCHEMA_VERSION } from "@/lib/storage";

export const MAX_PRESETS = 10;
export const PRESET_NAME_MAX = 40;

/**
 * What a preset stores: only each leg's distance and road type (including a mixed-road split).
 * Passengers, A/C (also per-leg overrides) and fuel settings are intentionally NOT part of a preset.
 */
export interface PresetSnapshot {
  legs: LegInput[];
}

function fail<T>(field: string, message: string): Result<T> {
  return { ok: false, errors: [{ field, message }] };
}

/**
 * Keeps only distanceKm, roadType and roadMix of a leg-like value. Anything that is not an object
 * is returned unchanged so that validation can report it.
 */
function keepDistanceAndRoad(leg: unknown): unknown {
  if (leg === null || typeof leg !== "object" || Array.isArray(leg)) {
    return leg;
  }

  const rec = leg as Record<string, unknown>;
  const kept: Record<string, unknown> = {
    distanceKm: rec.distanceKm,
    roadType: rec.roadType,
  };
  if (rec.roadMix !== undefined) {
    kept.roadMix = rec.roadMix;
  }
  return kept;
}

/**
 * Validates a preset snapshot by wrapping its legs in a TripInput with placeholder settings.
 * Returns the normalized legs (distance, road type, road mix only) or the engine's field errors.
 */
export function validatePresetSnapshot(
  snapshot: PresetSnapshot,
): Result<PresetSnapshot> {
  const rawLegs: unknown = snapshot.legs;
  const trip = {
    legs: Array.isArray(rawLegs) ? rawLegs.map(keepDistanceAndRoad) : rawLegs,
    climate: { acLevel: "off", rearBlower: false },
    passengerTier: "light",
    economics: {
      pricePerLiter: 1,
      rebatePercent: 0,
      literCap: null,
      pesoCap: null,
    },
  } as unknown as TripInput;

  const validated = validateTripInput(trip);
  if (!validated.ok) {
    return validated;
  }

  return { ok: true, data: { legs: validated.data.legs } };
}

/**
 * Validates a preset name: trimmed, 1 to PRESET_NAME_MAX characters, unique (case-insensitive).
 */
export function validatePresetName(
  name: string,
  existing: readonly Preset[] = [],
): Result<string> {
  const trimmed = typeof name === "string" ? name.trim() : "";

  if (trimmed.length === 0) {
    return fail<string>("name", "Enter a name for this preset.");
  }
  if (trimmed.length > PRESET_NAME_MAX) {
    return fail<string>(
      "name",
      `Name must be ${PRESET_NAME_MAX} characters or fewer.`,
    );
  }

  const lower = trimmed.toLowerCase();
  if (existing.some((preset) => preset.name.trim().toLowerCase() === lower)) {
    return fail<string>("name", "A preset with that name already exists.");
  }

  return { ok: true, data: trimmed };
}

/**
 * Adds a preset (newest first). Enforces the preset limit, name rules and snapshot validity.
 */
export function addPreset(
  existing: readonly Preset[],
  name: string,
  snapshot: PresetSnapshot,
  now: number,
  id: string,
): Result<Preset[]> {
  if (existing.length >= MAX_PRESETS) {
    return fail<Preset[]>(
      "presets",
      `You can save up to ${MAX_PRESETS} presets. Delete one first.`,
    );
  }

  const nameResult = validatePresetName(name, existing);
  if (!nameResult.ok) {
    return nameResult;
  }

  const snapshotResult = validatePresetSnapshot(snapshot);
  if (!snapshotResult.ok) {
    return snapshotResult;
  }

  const preset: Preset = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    id,
    name: nameResult.data,
    legs: snapshotResult.data.legs,
    createdAt: now,
  };

  return { ok: true, data: [preset, ...existing] };
}

/**
 * Removes the preset with the given id.
 */
export function removePreset(
  existing: readonly Preset[],
  id: string,
): Preset[] {
  return existing.filter((preset) => preset.id !== id);
}

function parseEntry(entry: unknown): Preset | null {
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
    return null;
  }

  const rec = entry as Record<string, unknown>;

  if (rec.schemaVersion !== STORAGE_SCHEMA_VERSION) {
    return null;
  }
  if (typeof rec.id !== "string" || rec.id.length === 0) {
    return null;
  }
  if (typeof rec.createdAt !== "number" || !Number.isFinite(rec.createdAt)) {
    return null;
  }

  const name = validatePresetName(rec.name as string);
  if (!name.ok) {
    return null;
  }

  const snapshot = validatePresetSnapshot({ legs: rec.legs as LegInput[] });
  if (!snapshot.ok) {
    return null;
  }

  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    id: rec.id,
    name: name.data,
    legs: snapshot.data.legs,
    createdAt: rec.createdAt,
  };
}

/**
 * Parses stored presets JSON. Never throws.
 * Drops malformed entries, wrong schemaVersions and duplicate ids; strips anything except distance
 * and road type from legs saved by older versions; returns newest first, at most MAX_PRESETS.
 */
export function parsePresets(raw: string | null): Preset[] {
  if (raw === null || raw.trim() === "") {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return [];
  }

  const rec = parsed as Record<string, unknown>;
  if (
    rec.schemaVersion !== STORAGE_SCHEMA_VERSION ||
    !Array.isArray(rec.presets)
  ) {
    return [];
  }

  const seen = new Set<string>();
  const presets: Preset[] = [];

  for (const entry of rec.presets) {
    const preset = parseEntry(entry);
    if (preset === null || seen.has(preset.id)) {
      continue;
    }
    seen.add(preset.id);
    presets.push(preset);
  }

  presets.sort((a, b) => b.createdAt - a.createdAt);
  return presets.slice(0, MAX_PRESETS);
}

/**
 * Sum of the distances (km) of a preset's legs.
 */
export function presetTotalKm(preset: Preset): number {
  return preset.legs.reduce((sum, leg) => sum + leg.distanceKm, 0);
}
