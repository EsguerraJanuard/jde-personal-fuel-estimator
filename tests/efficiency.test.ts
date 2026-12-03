import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BASELINE_KM_PER_L,
  MAX_DASHBOARD_KM_PER_L,
  MIN_DASHBOARD_KM_PER_L,
} from "@/config/dashboard";
import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import { calculateTrip } from "@/engine/calculator";
import { compareRoutes } from "@/engine/comparator";
import type { CompareInput, RoadType, TripInput } from "@/engine/types";
import { validateCompareInput, validateTripInput } from "@/engine/validators";
import {
  EFFICIENCY_STORAGE_KEY,
  isValidDashboardKmPerL,
  parseEfficiency,
  readEfficiencyRaw,
  saveEfficiency,
} from "@/lib/efficiencyReading";
import { STORAGE_SCHEMA_VERSION } from "@/lib/storage";

function makeTrip(baselineKmPerL?: number, distanceKm = 10): TripInput {
  const trip: TripInput = {
    legs: [{ distanceKm, roadType: "national" }],
    climate: { acLevel: "high", rearBlower: false },
    passengerTier: "light",
    economics: {
      pricePerLiter: 65,
      rebatePercent: 1,
      literCap: null,
      pesoCap: null,
    },
  };
  if (baselineKmPerL !== undefined) {
    trip.baselineKmPerL = baselineKmPerL;
  }
  return trip;
}

function makeCompare(baselineKmPerL?: number): CompareInput {
  const input: CompareInput = {
    routeA: {
      legs: [{ distanceKm: 10, roadType: "national" }],
      etaMinutes: 30,
    },
    routeB: {
      legs: [{ distanceKm: 8, roadType: "national" }],
      etaMinutes: 35,
    },
    climate: { acLevel: "high", rearBlower: false },
    passengerTier: "light",
    economics: {
      pricePerLiter: 65,
      rebatePercent: 1,
      literCap: null,
      pesoCap: null,
    },
  };
  if (baselineKmPerL !== undefined) {
    input.baselineKmPerL = baselineKmPerL;
  }
  return input;
}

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("dashboard baseline in the engine", () => {
  it("keeps the baseline equal to the National value in the config", () => {
    expect(BASELINE_KM_PER_L).toBe(EFFICIENCY_CONFIG.baseEfficiencyKmPerL.national);
  });

  it("changes nothing when the reading equals the baseline or is omitted", () => {
    const withBaseline = calculateTrip(makeTrip(BASELINE_KM_PER_L));
    const without = calculateTrip(makeTrip());

    expect(withBaseline.ok).toBe(true);
    expect(without.ok).toBe(true);
    if (withBaseline.ok && without.ok) {
      expect(withBaseline.data).toEqual(without.data);
      expect(without.data.exactLiters).toBe(0.97);
      expect(without.data.safeLiters).toBe(2.07);
    }
  });

  it("scales fuel use with the reading (9.27 km/L = 10% thirstier)", () => {
    const result = calculateTrip(makeTrip(9.27));

    expect(result.ok).toBe(true);
    if (result.ok) {
      const d = result.data;
      expect(d.legs[0].baseKmPerL).toBe(9.27);
      expect(d.legs[0].effectiveKmPerL).toBe(9.27);
      expect(d.exactLiters).toBe(1.08);
      expect(d.exactRawCost).toBe(70.12);
      expect(d.exactEffectiveCost).toBe(69.42);
      expect(d.safeLiters).toBe(2.19);
      expect(d.safeRawCost).toBe(142.13);
      expect(d.safeEffectiveCost).toBe(140.71);
    }
  });

  it("scales every road type by the same factor", () => {
    const roadTypes: RoadType[] = ["local", "national", "bypass", "expressway"];

    for (const roadType of roadTypes) {
      const trip = makeTrip(undefined, 1000);
      trip.legs = [{ distanceKm: 1000, roadType }];
      const scaledTrip = { ...trip, baselineKmPerL: 9.27 };

      const base = calculateTrip(trip);
      const scaled = calculateTrip(scaledTrip);

      expect(base.ok).toBe(true);
      expect(scaled.ok).toBe(true);
      if (base.ok && scaled.ok) {
        expect(scaled.data.exactLiters / base.data.exactLiters).toBeCloseTo(
          BASELINE_KM_PER_L / 9.27,
          2,
        );
      }
    }
  });

  it("passes the reading through route comparisons", () => {
    const result = compareRoutes(makeCompare(9.27));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.routeA.exactLiters).toBe(1.08);
      expect(result.data.routeB.exactLiters).toBe(0.86);
    }
  });
});

describe("baselineKmPerL validation", () => {
  it("accepts a missing value, null, and both ends of the range", () => {
    expect(validateTripInput(makeTrip()).ok).toBe(true);

    const withNull = { ...makeTrip(), baselineKmPerL: null } as unknown as TripInput;
    expect(validateTripInput(withNull).ok).toBe(true);

    expect(validateTripInput(makeTrip(MIN_DASHBOARD_KM_PER_L)).ok).toBe(true);
    expect(validateTripInput(makeTrip(MAX_DASHBOARD_KM_PER_L)).ok).toBe(true);
  });

  it("keeps the reading in the validated data", () => {
    const trip = validateTripInput(makeTrip(9.27));
    expect(trip.ok).toBe(true);
    if (trip.ok) {
      expect(trip.data.baselineKmPerL).toBe(9.27);
    }

    const compare = validateCompareInput(makeCompare(9.27));
    expect(compare.ok).toBe(true);
    if (compare.ok) {
      expect(compare.data.baselineKmPerL).toBe(9.27);
    }
  });

  it("rejects out-of-range and non-numeric readings on the right field", () => {
    const bad: unknown[] = [
      MIN_DASHBOARD_KM_PER_L - 0.01,
      MAX_DASHBOARD_KM_PER_L + 0.01,
      0,
      -5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      "10.3",
    ];

    for (const value of bad) {
      const trip = validateTripInput({
        ...makeTrip(),
        baselineKmPerL: value as number,
      });
      expect(trip.ok).toBe(false);
      if (!trip.ok) {
        expect(trip.errors.map((e) => e.field)).toContain("baselineKmPerL");
      }

      const compare = validateCompareInput({
        ...makeCompare(),
        baselineKmPerL: value as number,
      });
      expect(compare.ok).toBe(false);
      if (!compare.ok) {
        expect(compare.errors.map((e) => e.field)).toContain("baselineKmPerL");
      }
    }
  });

  it("reports a bad reading together with other input errors", () => {
    const trip = makeTrip(2);
    trip.legs = [];

    const result = validateTripInput(trip);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const fields = result.errors.map((e) => e.field);
      expect(fields).toContain("legs");
      expect(fields).toContain("baselineKmPerL");
    }
  });
});

describe("stored dashboard reading", () => {
  it("validates the range", () => {
    expect(isValidDashboardKmPerL(10.3)).toBe(true);
    expect(isValidDashboardKmPerL(MIN_DASHBOARD_KM_PER_L)).toBe(true);
    expect(isValidDashboardKmPerL(MAX_DASHBOARD_KM_PER_L)).toBe(true);
    expect(isValidDashboardKmPerL(2.9)).toBe(false);
    expect(isValidDashboardKmPerL(40.1)).toBe(false);
    expect(isValidDashboardKmPerL(Number.NaN)).toBe(false);
    expect(isValidDashboardKmPerL("10")).toBe(false);
  });

  it("returns null for null, blank, malformed or non-object input", () => {
    expect(parseEfficiency(null)).toBeNull();
    expect(parseEfficiency("")).toBeNull();
    expect(parseEfficiency("{bad json")).toBeNull();
    expect(parseEfficiency("[]")).toBeNull();
    expect(parseEfficiency("10.3")).toBeNull();
  });

  it("returns null on schemaVersion mismatch or an invalid reading", () => {
    const wrongVersion = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION + 1,
      kmPerL: 10.3,
      updatedAt: 1,
    });
    expect(parseEfficiency(wrongVersion)).toBeNull();

    for (const bad of [0, 2, 41, "10", null]) {
      const raw = JSON.stringify({
        schemaVersion: STORAGE_SCHEMA_VERSION,
        kmPerL: bad,
        updatedAt: 1,
      });
      expect(parseEfficiency(raw)).toBeNull();
    }
  });

  it("parses a valid reading and falls back to updatedAt 0 when it is missing", () => {
    const withDate = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      kmPerL: 9.8,
      updatedAt: 1700000000000,
    });
    expect(parseEfficiency(withDate)).toEqual({
      kmPerL: 9.8,
      updatedAt: 1700000000000,
    });

    const withoutDate = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      kmPerL: 9.8,
    });
    expect(parseEfficiency(withoutDate)).toEqual({ kmPerL: 9.8, updatedAt: 0 });
  });

  it("saves a valid reading with a date and reads it back", () => {
    const store = stubStorage();

    expect(saveEfficiency(9.8)).toBe(true);
    expect(store.has(EFFICIENCY_STORAGE_KEY)).toBe(true);

    const parsed = parseEfficiency(readEfficiencyRaw());
    expect(parsed?.kmPerL).toBe(9.8);
    expect(parsed !== null && parsed.updatedAt > 0).toBe(true);
  });

  it("rejects invalid readings without writing anything", () => {
    const store = stubStorage();

    for (const bad of [0, -1, 2.9, 40.1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(saveEfficiency(bad)).toBe(false);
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

    expect(saveEfficiency(10.3)).toBe(false);
    expect(readEfficiencyRaw()).toBeNull();
  });
});
