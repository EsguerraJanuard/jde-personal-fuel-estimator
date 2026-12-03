import {
  MAX_DASHBOARD_KM_PER_L,
  MIN_DASHBOARD_KM_PER_L,
} from "@/config/dashboard";
import { STORAGE_SCHEMA_VERSION } from "@/lib/storage";

export const EFFICIENCY_STORAGE_KEY = "gas-estimator:dashboard-kmpl";

/**
 * The remembered dashboard km/L reading and when it was last updated (ms since epoch, 0 if unknown).
 */
export interface StoredEfficiency {
  kmPerL: number;
  updatedAt: number;
}

const listeners = new Set<() => void>();

/**
 * True for a finite reading inside the accepted dashboard km/L range.
 */
export function isValidDashboardKmPerL(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= MIN_DASHBOARD_KM_PER_L &&
    value <= MAX_DASHBOARD_KM_PER_L
  );
}

/**
 * Pure parser for the stored reading JSON. Returns null for anything invalid. Never throws.
 */
export function parseEfficiency(raw: string | null): StoredEfficiency | null {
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

  const rec = parsed as Record<string, unknown>;
  if (rec.schemaVersion !== STORAGE_SCHEMA_VERSION) {
    return null;
  }
  if (!isValidDashboardKmPerL(rec.kmPerL)) {
    return null;
  }

  const updatedAt =
    typeof rec.updatedAt === "number" && Number.isFinite(rec.updatedAt)
      ? rec.updatedAt
      : 0;

  return { kmPerL: rec.kmPerL, updatedAt };
}

/**
 * Safely reads the raw reading JSON from localStorage. Returns null on SSR or storage errors.
 */
export function readEfficiencyRaw(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage.getItem(EFFICIENCY_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Saves the dashboard reading with today's date. Returns false for an invalid reading or when
 * storage is unavailable (for example Safari private mode). Never throws.
 */
export function saveEfficiency(kmPerL: number): boolean {
  if (typeof window === "undefined" || !isValidDashboardKmPerL(kmPerL)) {
    return false;
  }

  const payload = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    kmPerL,
    updatedAt: Date.now(),
  };

  try {
    window.localStorage.setItem(
      EFFICIENCY_STORAGE_KEY,
      JSON.stringify(payload),
    );
  } catch {
    return false;
  }

  for (const listener of listeners) {
    listener();
  }
  return true;
}

/**
 * Subscribes to reading changes in this tab and (via storage events) other tabs.
 */
export function subscribeEfficiency(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === EFFICIENCY_STORAGE_KEY || event.key === null) {
      listener();
    }
  };

  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
