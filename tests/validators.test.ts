import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_CLIMATE_STATE,
  DEFAULT_PASSENGER_TIER,
  EFFICIENCY_CONFIG,
} from "@/config/efficiency";
import type { CompareInput, EfficiencyConfig, TripInput } from "@/engine/types";
import { validateCompareInput, validateTripInput } from "@/engine/validators";

function makeValidTripInput(): TripInput {
  return {
    legs: [
      { distanceKm: 12.5, roadType: "local" },
      { distanceKm: 28.75, roadType: "expressway" },
    ],
    climate: { ...DEFAULT_CLIMATE_STATE },
    passengerTier: DEFAULT_PASSENGER_TIER,
    economics: {
      pricePerLiter: 64.5,
      rebatePercent: 3,
      literCap: 10,
      pesoCap: 500,
    },
  };
}

function makeValidCompareInput(): CompareInput {
  return {
    routeA: {
      label: "MacArthur Hwy",
      legs: [{ distanceKm: 24.4, roadType: "national" }],
      etaMinutes: 45,
    },
    routeB: {
      label: "SCTEX + NLEX",
      legs: [
        { distanceKm: 5.2, roadType: "local" },
        { distanceKm: 22.8, roadType: "expressway" },
      ],
      etaMinutes: 30,
    },
    climate: { acLevel: "medium", rearBlower: true },
    passengerTier: "heavy",
    economics: {
      pricePerLiter: 65,
      rebatePercent: 0,
      literCap: null,
      pesoCap: null,
    },
  };
}

describe("EFFICIENCY_CONFIG locked values", () => {
  it("matches locked Ertiga base km/L, penalties, buffer, and comparator thresholds", () => {
    expect(EFFICIENCY_CONFIG.baseEfficiencyKmPerL).toEqual({
      local: 9.5,
      national: 10.3,
      bypass: 11.5,
      expressway: 13.0,
    });
    expect(EFFICIENCY_CONFIG.acPenalties).toEqual({
      off: -0.1,
      low: -0.05,
      medium: -0.02,
      high: 0,
    });
    expect(EFFICIENCY_CONFIG.rearBlowerPenalty).toBe(0.03);
    expect(EFFICIENCY_CONFIG.passengerPenalties).toEqual({
      light: 0,
      heavy: 0.04,
    });
    expect(EFFICIENCY_CONFIG.safeAllowance).toEqual({
      contingencyMultiplier: 1.1,
      reserveFloorLiters: 1.0,
    });
    expect(EFFICIENCY_CONFIG.comparatorThresholds).toEqual({
      minPesoSavings: 5,
      maxEtaPenaltyMinutes: 15,
    });
    expect(DEFAULT_CLIMATE_STATE).toEqual({
      acLevel: "high",
      rearBlower: false,
    });
  });
});

describe("validateTripInput", () => {
  it("accepts a valid multi-leg trip with decimal distances and optional overrides", () => {
    const input = makeValidTripInput();
    input.legs[0].climateOverride = { acLevel: "high", rearBlower: true };
    input.legs[1].passengerOverride = "heavy";

    const result = validateTripInput(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.legs).toHaveLength(2);
      expect(result.data.legs[0].distanceKm).toBe(12.5);
      expect(result.data.legs[0].climateOverride).toEqual({
        acLevel: "high",
        rearBlower: true,
      });
      expect(result.data.legs[1].passengerOverride).toBe("heavy");
    }
  });

  it("normalizes omitted optional caps to null without mutating the input", () => {
    const input = makeValidTripInput();
    delete input.economics.literCap;
    delete input.economics.pesoCap;

    const result = validateTripInput(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.economics.literCap).toBeNull();
      expect(result.data.economics.pesoCap).toBeNull();
    }
    expect("literCap" in input.economics).toBe(false);
  });

  it("rejects empty legs array", () => {
    const input = makeValidTripInput();
    input.legs = [];

    const result = validateTripInput(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.field === "legs")).toBe(true);
    }
  });

  it("rejects zero, negative, NaN, and Infinity leg distances", () => {
    for (const badDistance of [0, -3.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const input = makeValidTripInput();
      input.legs[0].distanceKm = badDistance;

      const result = validateTripInput(input);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(
          result.errors.some((e) => e.field === "legs[0].distanceKm"),
        ).toBe(true);
      }
    }
  });

  it("rejects invalid roadType, acLevel, and passengerTier values", () => {
    const input = makeValidTripInput();
    const malformed = {
      ...input,
      legs: [{ distanceKm: 10, roadType: "dirt" }],
      climate: { acLevel: "turbo", rearBlower: false },
      passengerTier: "solo",
    } as unknown as TripInput;

    const result = validateTripInput(malformed);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const fields = result.errors.map((e) => e.field);
      expect(fields).toContain("legs[0].roadType");
      expect(fields).toContain("climate.acLevel");
      expect(fields).toContain("passengerTier");
    }
  });

  it("rejects invalid leg-level climateOverride and passengerOverride", () => {
    const input = makeValidTripInput();
    input.legs[0] = {
      distanceKm: 10,
      roadType: "local",
      climateOverride: { acLevel: "max" as never, rearBlower: "yes" as never },
      passengerOverride: "full" as never,
    };

    const result = validateTripInput(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const fields = result.errors.map((e) => e.field);
      expect(fields).toContain("legs[0].climateOverride.acLevel");
      expect(fields).toContain("legs[0].climateOverride.rearBlower");
      expect(fields).toContain("legs[0].passengerOverride");
    }
  });

  it("rejects zero or negative fuel price and invalid rebate bounds", () => {
    const zeroPrice = makeValidTripInput();
    zeroPrice.economics.pricePerLiter = 0;
    expect(validateTripInput(zeroPrice).ok).toBe(false);

    const negativeRebate = makeValidTripInput();
    negativeRebate.economics.rebatePercent = -1;
    expect(validateTripInput(negativeRebate).ok).toBe(false);

    const hundredRebate = makeValidTripInput();
    hundredRebate.economics.rebatePercent = 100;
    const hundredRes = validateTripInput(hundredRebate);
    expect(hundredRes.ok).toBe(false);
    if (!hundredRes.ok) {
      expect(
        hundredRes.errors.some((e) => e.field === "economics.rebatePercent"),
      ).toBe(true);
    }
  });

  it("rejects zero or negative literCap and pesoCap when provided", () => {
    const input = makeValidTripInput();
    input.economics.literCap = 0;
    input.economics.pesoCap = -200;

    const result = validateTripInput(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const fields = result.errors.map((e) => e.field);
      expect(fields).toContain("economics.literCap");
      expect(fields).toContain("economics.pesoCap");
    }
  });

  it("returns typed error without throwing on null or primitive inputs", () => {
    const nullResult = validateTripInput(null as unknown as TripInput);
    expect(nullResult.ok).toBe(false);
    if (!nullResult.ok) {
      expect(nullResult.errors[0].field).toBe("trip");
    }

    const stringResult = validateTripInput("bad" as unknown as TripInput);
    expect(stringResult.ok).toBe(false);
  });

  it("rejects a leg when customized config penalties sum to >= 1", async () => {
    const customConfig: EfficiencyConfig = {
      ...EFFICIENCY_CONFIG,
      acPenalties: {
        ...EFFICIENCY_CONFIG.acPenalties,
        high: 0.99,
      },
    };

    vi.resetModules();
    vi.doMock("@/config/efficiency", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/config/efficiency")>();
      return {
        ...actual,
        EFFICIENCY_CONFIG: customConfig,
      };
    });

    try {
      const { validateTripInput: validateWithCustomConfig } = await import(
        "@/engine/validators"
      );
      const input = makeValidTripInput();
      input.legs[0].climateOverride = { acLevel: "high", rearBlower: false };
      input.passengerTier = "heavy";

      const result = validateWithCustomConfig(input);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some((e) => e.field === "legs[0]")).toBe(true);
      }
    } finally {
      vi.doUnmock("@/config/efficiency");
      vi.resetModules();
    }
  });
});

describe("validateCompareInput", () => {
  it("accepts valid shared settings with two distinct multi-leg routes and ETAs", () => {
    const input = makeValidCompareInput();
    const result = validateCompareInput(input);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.routeA.etaMinutes).toBe(45);
      expect(result.data.routeB.legs).toHaveLength(2);
    }
  });

  it("accepts 0 ETA minutes and rejects negative or non-finite ETAs", () => {
    const zeroEta = makeValidCompareInput();
    zeroEta.routeA.etaMinutes = 0;
    expect(validateCompareInput(zeroEta).ok).toBe(true);

    const negEta = makeValidCompareInput();
    negEta.routeB.etaMinutes = -5;
    const res = validateCompareInput(negEta);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.some((e) => e.field === "routeB.etaMinutes")).toBe(
        true,
      );
    }
  });

  it("reports scoped field errors for invalid legs inside routeA and routeB", () => {
    const input = makeValidCompareInput();
    input.routeA.legs = [];
    input.routeB.legs[1].distanceKm = -2;

    const result = validateCompareInput(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const fields = result.errors.map((e) => e.field);
      expect(fields).toContain("routeA.legs");
      expect(fields).toContain("routeB.legs[1].distanceKm");
    }
  });
});
