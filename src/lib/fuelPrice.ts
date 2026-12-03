import { CASHBACK_PERCENT } from "@/config/fuel";
import type { FuelEconomics } from "@/engine/types";
import { STORAGE_SCHEMA_VERSION } from "@/lib/storage";

export const FUEL_STORAGE_KEY = "gas-estimator:fuel";
export const MAX_FUEL_PRICE = 1000;

/**
 * The remembered pump price and when it was last updated (ms since epoch, 0 if unknown).
 */
export interface StoredFuelPrice {
  pricePerLiter: number;
  updatedAt: number;
}

const listeners = new Set<() => void>();

/**
 * True for a finite price greater than 0 and at most MAX_FUEL_PRICE.
 */
export function isValidFuelPrice(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= MAX_FUEL_PRICE
  );
}

/**
 * Pure parser for the stored fuel price JSON. Returns null for anything invalid. Never throws.
 */
export function parseFuelPrice(raw: string | null): StoredFuelPrice | null {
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
  if (!isValidFuelPrice(rec.pricePerLiter)) {
    return null;
  }

  const updatedAt =
    typeof rec.updatedAt === "number" && Number.isFinite(rec.updatedAt)
      ? rec.updatedAt
      : 0;

  return { pricePerLiter: rec.pricePerLiter, updatedAt };
}

/**
 * Safely reads the raw fuel price JSON from localStorage. Returns null on SSR or storage errors.
 */
export function readFuelPriceRaw(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage.getItem(FUEL_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Saves the pump price with today's date. Returns false for an invalid price or when
 * storage is unavailable (for example Safari private mode). Never throws.
 */
export function saveFuelPrice(pricePerLiter: number): boolean {
  if (typeof window === "undefined" || !isValidFuelPrice(pricePerLiter)) {
    return false;
  }

  const payload = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    pricePerLiter,
    updatedAt: Date.now(),
  };

  try {
    window.localStorage.setItem(FUEL_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    return false;
  }

  for (const listener of listeners) {
    listener();
  }
  return true;
}

/**
 * Subscribes to fuel price changes in this tab and (via storage events) other tabs.
 */
export function subscribeFuelPrice(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === FUEL_STORAGE_KEY || event.key === null) {
      listener();
    }
  };

  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * The economics the app always uses: the remembered pump price, fixed cashback, and no caps.
 */
export function fixedEconomics(pricePerLiter: number): FuelEconomics {
  return {
    pricePerLiter,
    rebatePercent: CASHBACK_PERCENT,
    literCap: null,
    pesoCap: null,
  };
}
