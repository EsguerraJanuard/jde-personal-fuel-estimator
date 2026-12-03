import { afterEach, describe, expect, it, vi } from "vitest";
import { CASHBACK_PERCENT } from "@/config/fuel";
import { calculateTrip } from "@/engine/calculator";
import type { TripInput } from "@/engine/types";
import {
  FUEL_STORAGE_KEY,
  fixedEconomics,
  MAX_FUEL_PRICE,
  parseFuelPrice,
  readFuelPriceRaw,
  saveFuelPrice,
} from "@/lib/fuelPrice";
import { STORAGE_SCHEMA_VERSION } from "@/lib/storage";

function stubStorage(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  return store;
}

function makeTrip(pricePerLiter: number): TripInput {
  return {
    legs: [{ distanceKm: 10, roadType: "national" }],
    climate: { acLevel: "high", rearBlower: false },
    passengerTier: "light",
    economics: fixedEconomics(pricePerLiter),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parseFuelPrice", () => {
  it("returns null for null, blank, malformed or non-object input", () => {
    expect(parseFuelPrice(null)).toBeNull();
    expect(parseFuelPrice("")).toBeNull();
    expect(parseFuelPrice("{bad json")).toBeNull();
    expect(parseFuelPrice("[]")).toBeNull();
    expect(parseFuelPrice("42")).toBeNull();
  });

  it("returns null on schemaVersion mismatch", () => {
    const raw = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION + 1,
      pricePerLiter: 65,
      updatedAt: 1,
    });
    expect(parseFuelPrice(raw)).toBeNull();
  });

  it("rejects zero, negative, non-numeric, null and absurdly large prices", () => {
    for (const bad of [0, -5, "65", null, MAX_FUEL_PRICE + 1]) {
      const raw = JSON.stringify({
        schemaVersion: STORAGE_SCHEMA_VERSION,
        pricePerLiter: bad,
        updatedAt: 1,
      });
      expect(parseFuelPrice(raw)).toBeNull();
    }
  });

  it("parses a valid price and falls back to updatedAt 0 when it is missing", () => {
    const withDate = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      pricePerLiter: 65.5,
      updatedAt: 1700000000000,
    });
    expect(parseFuelPrice(withDate)).toEqual({
      pricePerLiter: 65.5,
      updatedAt: 1700000000000,
    });

    const withoutDate = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      pricePerLiter: 65.5,
    });
    expect(parseFuelPrice(withoutDate)).toEqual({
      pricePerLiter: 65.5,
      updatedAt: 0,
    });
  });
});

describe("saveFuelPrice", () => {
  it("saves a valid price with a date and reads it back", () => {
    const store = stubStorage();

    expect(saveFuelPrice(65.5)).toBe(true);
    expect(store.has(FUEL_STORAGE_KEY)).toBe(true);

    const parsed = parseFuelPrice(readFuelPriceRaw());
    expect(parsed?.pricePerLiter).toBe(65.5);
    expect(parsed !== null && parsed.updatedAt > 0).toBe(true);
  });

  it("rejects invalid prices without writing anything", () => {
    const store = stubStorage();

    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, MAX_FUEL_PRICE + 1]) {
      expect(saveFuelPrice(bad)).toBe(false);
    }
    expect(store.size).toBe(0);
  });

  it("never throws when storage throws (Safari private mode)", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("SecurityError");
        },
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    expect(saveFuelPrice(65)).toBe(false);
    expect(readFuelPriceRaw()).toBeNull();
  });
});

describe("fixedEconomics", () => {
  it("uses the fixed cashback and no caps", () => {
    expect(CASHBACK_PERCENT).toBe(1);
    expect(fixedEconomics(65)).toEqual({
      pricePerLiter: 65,
      rebatePercent: 1,
      literCap: null,
      pesoCap: null,
    });
  });
});

describe("estimate with the fixed economics", () => {
  it("matches the worked example at 1% cashback and has no cap results", () => {
    const result = calculateTrip(makeTrip(65));

    expect(result.ok).toBe(true);
    if (result.ok) {
      const d = result.data;
      expect(d.exactLiters).toBe(0.97);
      expect(d.exactRawCost).toBe(63.11);
      expect(d.exactEffectiveCost).toBe(62.48);
      expect(d.safeLiters).toBe(2.07);
      expect(d.safeRawCost).toBe(134.42);
      expect(d.safeEffectiveCost).toBe(133.07);
      expect(d.exactCapChecks).toEqual([]);
      expect(d.safeCapChecks).toEqual([]);
      expect(d.isHardBlocked).toBe(false);
      expect(d.maxReachableKm).toBeNull();
      expect(d.maxSafeReachableKm).toBeNull();
    }
  });

  it("changes the cost but not the liters when the pump price changes", () => {
    const result = calculateTrip(makeTrip(70));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.exactLiters).toBe(0.97);
      expect(result.data.safeLiters).toBe(2.07);
      expect(result.data.exactRawCost).toBe(67.96);
    }
  });
});
