import { afterEach, describe, expect, it, vi } from "vitest";
import type { TripInput } from "@/engine/types";
import {
  loadStoredTrip,
  parseStoredTrip,
  saveStoredTrip,
  STORAGE_SCHEMA_VERSION,
  TRIP_STORAGE_KEY,
} from "@/lib/storage";

function makeSampleTrip(): TripInput {
  return {
    legs: [
      {
        distanceKm: 12.5,
        roadType: "national",
        climateOverride: { acLevel: "high" },
      },
    ],
    climate: { acLevel: "medium", rearBlower: false },
    passengerTier: "light",
    economics: {
      pricePerLiter: 65,
      rebatePercent: 3,
      literCap: 4.67,
      pesoCap: null,
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("parseStoredTrip", () => {
  it("returns null on null or blank input", () => {
    expect(parseStoredTrip(null)).toBeNull();
    expect(parseStoredTrip("")).toBeNull();
    expect(parseStoredTrip("   ")).toBeNull();
  });

  it("returns null without throwing on malformed JSON", () => {
    expect(parseStoredTrip("{not valid json")).toBeNull();
  });

  it("returns null on schemaVersion mismatch", () => {
    const raw = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION + 1,
      trip: makeSampleTrip(),
    });
    expect(parseStoredTrip(raw)).toBeNull();
  });

  it("returns null when stored trip payload fails validateTripInput", () => {
    const raw = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      trip: {
        ...makeSampleTrip(),
        legs: [],
      },
    });
    expect(parseStoredTrip(raw)).toBeNull();
  });

  it("round-trips a valid StoredTrip payload", () => {
    const sample = makeSampleTrip();
    const raw = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      trip: sample,
    });

    const parsed = parseStoredTrip(raw);
    expect(parsed).toEqual(sample);
  });
});

describe("localStorage helpers", () => {
  it("saves and reloads a valid trip safely", () => {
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

    const sample = makeSampleTrip();
    expect(saveStoredTrip(sample)).toBe(true);
    expect(store.has(TRIP_STORAGE_KEY)).toBe(true);
    expect(loadStoredTrip()).toEqual(sample);
  });

  it("never throws when localStorage access throws (Safari private mode)", () => {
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

    expect(saveStoredTrip(makeSampleTrip())).toBe(false);
    expect(loadStoredTrip()).toBeNull();
  });
});
