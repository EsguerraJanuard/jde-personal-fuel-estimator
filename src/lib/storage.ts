import type {
  Preset,
  PresetCollection,
  StoredTrip,
  TripInput,
} from "@/engine/types";
import { validateTripInput } from "@/engine/validators";

export const STORAGE_SCHEMA_VERSION = 2;
export const TRIP_STORAGE_KEY = "gas-estimator:trip";
export const PRESETS_STORAGE_KEY = "gas-estimator:presets";

const tripListeners = new Set<() => void>();
const presetListeners = new Set<() => void>();

function notify(listeners: Set<() => void>): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribeToKey(
  listeners: Set<() => void>,
  key: string,
  listener: () => void,
): () => void {
  listeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) {
      listener();
    }
  };

  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function readRaw(key: string): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Pure parser for stored trip JSON.
 * Returns null on null input, malformed JSON, schemaVersion mismatch, or invalid TripInput.
 * Never throws.
 */
export function parseStoredTrip(raw: string | null): TripInput | null {
  if (raw === null || raw.trim() === "") {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  if (record.schemaVersion !== STORAGE_SCHEMA_VERSION) {
    return null;
  }

  const validated = validateTripInput(record.trip as TripInput);
  return validated.ok ? validated.data : null;
}

/**
 * Safely reads the raw trip JSON string from localStorage. Returns null on SSR or storage errors.
 */
export function readStoredTripRaw(): string | null {
  return readRaw(TRIP_STORAGE_KEY);
}

/**
 * Loads and validates the latest stored trip inputs from localStorage.
 */
export function loadStoredTrip(): TripInput | null {
  return parseStoredTrip(readStoredTripRaw());
}

/**
 * Persists a validated TripInput with schemaVersion to localStorage.
 * Returns false if storage is unavailable (e.g. Safari private mode) without throwing.
 */
export function saveStoredTrip(trip: TripInput): boolean {
  const payload: StoredTrip = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    trip,
  };

  if (!writeRaw(TRIP_STORAGE_KEY, JSON.stringify(payload))) {
    return false;
  }

  notify(tripListeners);
  return true;
}

/**
 * Subscribes to stored trip changes across this tab and browser storage events.
 */
export function subscribeTripStorage(listener: () => void): () => void {
  return subscribeToKey(tripListeners, TRIP_STORAGE_KEY, listener);
}

/**
 * Safely reads the raw presets JSON string from localStorage. Returns null on SSR or storage errors.
 */
export function readPresetsRaw(): string | null {
  return readRaw(PRESETS_STORAGE_KEY);
}

/**
 * Persists the preset list (with schemaVersion) to localStorage.
 * Returns false if storage is unavailable without throwing.
 */
export function savePresets(presets: Preset[]): boolean {
  const payload: PresetCollection = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    presets,
  };

  if (!writeRaw(PRESETS_STORAGE_KEY, JSON.stringify(payload))) {
    return false;
  }

  notify(presetListeners);
  return true;
}

/**
 * Subscribes to stored preset changes across this tab and browser storage events.
 */
export function subscribePresets(listener: () => void): () => void {
  return subscribeToKey(presetListeners, PRESETS_STORAGE_KEY, listener);
}
