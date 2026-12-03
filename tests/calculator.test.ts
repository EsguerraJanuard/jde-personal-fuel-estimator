import { describe, expect, it } from "vitest";
import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import {
  calculatePenaltyFraction,
  calculateTrip,
  effectiveKmPerL,
  resolveLegSettings,
  round2,
} from "@/engine/calculator";
import type { RoadType, TripInput, TripResult } from "@/engine/types";

function hasAtMostTwoDecimals(value: number): boolean {
  return Math.abs(Math.round(value * 100) - value * 100) < 1e-9;
}

function assertAllOutputsRoundedTo2Decimals(result: TripResult): void {
  const topNumbers = [
    result.totalDistanceKm,
    result.weightedAverageKmPerL,
    result.exactLiters,
    result.exactRawCost,
    result.exactEffectiveCost,
    result.safeLiters,
    result.safeRawCost,
    result.safeEffectiveCost,
  ];

  for (const num of topNumbers) {
    expect(hasAtMostTwoDecimals(num)).toBe(true);
  }

  if (result.maxReachableKm !== null) {
    expect(hasAtMostTwoDecimals(result.maxReachableKm)).toBe(true);
  }
  if (result.maxSafeReachableKm !== null) {
    expect(hasAtMostTwoDecimals(result.maxSafeReachableKm)).toBe(true);
  }

  for (const leg of result.legs) {
    for (const num of [
      leg.distanceKm,
      leg.baseKmPerL,
      leg.totalPenaltyFraction,
      leg.effectiveKmPerL,
      leg.liters,
      leg.rawCost,
      leg.effectiveCost,
    ]) {
      expect(hasAtMostTwoDecimals(num)).toBe(true);
    }
  }

  for (const check of [...result.exactCapChecks, ...result.safeCapChecks]) {
    for (const num of [check.capValue, check.actualValue, check.difference]) {
      expect(hasAtMostTwoDecimals(num)).toBe(true);
    }
  }
}

// The app's real default: A/C on (always "high") and 1-3 occupants, which is the condition
// the dashboard km/L reading already reflects, so there is no adjustment.
function makeBaseTrip(): TripInput {
  return {
    legs: [{ distanceKm: 10, roadType: "national" }],
    climate: { acLevel: "high", rearBlower: false },
    passengerTier: "light",
    economics: {
      pricePerLiter: 65,
      rebatePercent: 3,
      literCap: null,
      pesoCap: null,
    },
  };
}

describe("calculator pure helpers", () => {
  it("rounds cleanly with IEEE-754 float edge cases and normalizes -0", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.675)).toBe(2.68);
    expect(round2(-1.005)).toBe(-1.01);
    expect(round2(-0.001)).toBe(0);
    expect(Object.is(round2(-0.001), -0)).toBe(false);
  });

  it("resolves leg overrides over trip defaults without mutating input", () => {
    const resolved = resolveLegSettings(
      {
        distanceKm: 5,
        roadType: "local",
        climateOverride: { rearBlower: true },
      },
      { acLevel: "medium", rearBlower: false },
      "light",
    );

    expect(resolved).toEqual({
      climate: { acLevel: "medium", rearBlower: true },
      passengerTier: "light",
    });
  });

  it("computes full-precision effectiveKmPerL relative to the dashboard conditions", () => {
    // A/C on + 1-3 occupants is the dashboard condition: no adjustment.
    expect(
      effectiveKmPerL(
        "national",
        { acLevel: "high", rearBlower: false },
        "light",
      ),
    ).toBeCloseTo(10.3, 10);

    // A/C off is better: 10.3 * 1.10.
    expect(
      effectiveKmPerL(
        "national",
        { acLevel: "off", rearBlower: false },
        "light",
      ),
    ).toBeCloseTo(11.33, 10);

    // 4+ occupants is worse: 10.3 * 0.96.
    expect(
      effectiveKmPerL(
        "national",
        { acLevel: "high", rearBlower: false },
        "heavy",
      ),
    ).toBeCloseTo(9.888, 10);
  });
});

describe("calculateTrip", () => {
  it("computes liters = 10 / (base * 1.10) for each road type with A/C off and light load", () => {
    const roadTypes: RoadType[] = ["local", "national", "bypass", "expressway"];

    for (const roadType of roadTypes) {
      const base = EFFICIENCY_CONFIG.baseEfficiencyKmPerL[roadType];
      const expectedLiters = round2(10 / (base * 1.1));

      const result = calculateTrip({
        legs: [{ distanceKm: 10, roadType }],
        climate: { acLevel: "off", rearBlower: false },
        passengerTier: "light",
        economics: { pricePerLiter: 65, rebatePercent: 0 },
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.exactLiters).toBe(expectedLiters);
        assertAllOutputsRoundedTo2Decimals(result.data);
      }
    }
  });

  it("uses the dashboard figure as is for the usual case, better for A/C off, worse for 4+ occupants", () => {
    const usual = calculateTrip(makeBaseTrip());
    const acOff = calculateTrip({
      ...makeBaseTrip(),
      climate: { acLevel: "off", rearBlower: false },
    });
    const heavy = calculateTrip({
      ...makeBaseTrip(),
      passengerTier: "heavy",
    });

    expect(usual.ok).toBe(true);
    expect(acOff.ok).toBe(true);
    expect(heavy.ok).toBe(true);
    if (usual.ok && acOff.ok && heavy.ok) {
      expect(usual.data.exactLiters).toBe(0.97);
      expect(acOff.data.exactLiters).toBe(0.88);
      expect(heavy.data.exactLiters).toBe(1.01);
    }
  });

  it("stacks A/C high + rear blower + heavy passengers additively to 0.07", () => {
    const penalty = calculatePenaltyFraction(
      { acLevel: "high", rearBlower: true },
      "heavy",
    );
    expect(penalty).toBeCloseTo(0.07, 10);

    const result = calculateTrip({
      legs: [{ distanceKm: 10, roadType: "expressway" }],
      climate: { acLevel: "high", rearBlower: true },
      passengerTier: "heavy",
      economics: { pricePerLiter: 65, rebatePercent: 0 },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.legs[0].totalPenaltyFraction).toBe(0.07);
      expect(result.data.legs[0].effectiveKmPerL).toBe(12.09);
      assertAllOutputsRoundedTo2Decimals(result.data);
    }
  });

  it("adds 0 for rear blower when A/C is off", () => {
    const result = calculateTrip({
      legs: [{ distanceKm: 10, roadType: "local" }],
      climate: { acLevel: "off", rearBlower: true },
      passengerTier: "light",
      economics: { pricePerLiter: 65, rebatePercent: 0 },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.legs[0].totalPenaltyFraction).toBe(-0.1);
      expect(result.data.legs[0].effectiveKmPerL).toBe(round2(9.5 * 1.1));
      assertAllOutputsRoundedTo2Decimals(result.data);
    }
  });

  it("applies per-leg climateOverride and passengerOverride only to the targeted leg", () => {
    const result = calculateTrip({
      legs: [
        { distanceKm: 10, roadType: "local" },
        {
          distanceKm: 10,
          roadType: "local",
          climateOverride: { acLevel: "high", rearBlower: true },
        },
        {
          distanceKm: 10,
          roadType: "local",
          passengerOverride: "heavy",
        },
      ],
      climate: { acLevel: "medium", rearBlower: false },
      passengerTier: "light",
      economics: { pricePerLiter: 65, rebatePercent: 0 },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      const [leg0, leg1, leg2] = result.data.legs;

      expect(leg0.effectiveClimate).toEqual({
        acLevel: "medium",
        rearBlower: false,
      });
      expect(leg0.effectivePassengerTier).toBe("light");
      expect(leg0.totalPenaltyFraction).toBe(-0.02);

      expect(leg1.effectiveClimate).toEqual({
        acLevel: "high",
        rearBlower: true,
      });
      expect(leg1.effectivePassengerTier).toBe("light");
      expect(leg1.totalPenaltyFraction).toBe(0.03);

      expect(leg2.effectiveClimate).toEqual({
        acLevel: "medium",
        rearBlower: false,
      });
      expect(leg2.effectivePassengerTier).toBe("heavy");
      expect(leg2.totalPenaltyFraction).toBe(0.02);

      assertAllOutputsRoundedTo2Decimals(result.data);
    }
  });

  it("matches every value of the worked example (A/C on, 1-3 occupants, no caps)", () => {
    const result = calculateTrip(makeBaseTrip());

    expect(result.ok).toBe(true);
    if (result.ok) {
      const d = result.data;
      expect(d.legs[0].totalPenaltyFraction).toBe(0);
      expect(d.legs[0].effectiveKmPerL).toBe(10.3);
      expect(d.exactLiters).toBe(0.97);
      expect(d.exactRawCost).toBe(63.11);
      expect(d.exactEffectiveCost).toBe(61.21);
      expect(d.safeLiters).toBe(2.07);
      expect(d.safeRawCost).toBe(134.42);
      expect(d.safeEffectiveCost).toBe(130.38);
      expect(d.maxReachableKm).toBeNull();
      expect(d.maxSafeReachableKm).toBeNull();
      expect(d.governingCapType).toBeNull();
      expect(d.exactCapChecks).toEqual([]);
      expect(d.safeCapChecks).toEqual([]);
      expect(d.isHardBlocked).toBe(false);
      assertAllOutputsRoundedTo2Decimals(d);
    }
  });

  it("matches the worked example with literCap = 4.67", () => {
    const input = makeBaseTrip();
    input.economics.literCap = 4.67;

    const result = calculateTrip(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const d = result.data;
      expect(d.maxReachableKm).toBe(48.1);
      expect(d.maxSafeReachableKm).toBe(34.36);
      expect(d.governingCapType).toBe("liter");
      expect(d.isHardBlocked).toBe(false);
      expect(d.exactCapChecks[0]).toMatchObject({
        capType: "liter",
        capValue: 4.67,
        actualValue: 0.97,
        isOver: false,
        isHardBlock: false,
      });
      expect(d.warnings).toEqual([]);
      assertAllOutputsRoundedTo2Decimals(d);
    }
  });

  it("does not hard-block when unrounded liters exceed cap only below 2-decimal precision", () => {
    const input = makeBaseTrip();
    input.economics.literCap = 0.97;

    const result = calculateTrip(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.exactCapChecks[0]).toMatchObject({
        capType: "liter",
        capValue: 0.97,
        actualValue: 0.97,
        difference: 0,
        isOver: false,
        isHardBlock: false,
      });
      expect(result.data.isHardBlocked).toBe(false);
      assertAllOutputsRoundedTo2Decimals(result.data);
    }
  });

  it("hard-blocks when exact cap is exceeded, and keeps safe cap exceeded advisory only", () => {
    const exactOver = makeBaseTrip();
    exactOver.economics.literCap = 0.5;

    const exactRes = calculateTrip(exactOver);
    expect(exactRes.ok).toBe(true);
    if (exactRes.ok) {
      expect(exactRes.data.exactCapChecks[0].isOver).toBe(true);
      expect(exactRes.data.exactCapChecks[0].isHardBlock).toBe(true);
      expect(exactRes.data.isHardBlocked).toBe(true);
      expect(exactRes.data.maxSafeReachableKm).toBe(0);
      expect(exactRes.data.warnings.some((w) => w.startsWith("Hard block"))).toBe(
        true,
      );
      assertAllOutputsRoundedTo2Decimals(exactRes.data);
    }

    const safeOnlyOver = makeBaseTrip();
    safeOnlyOver.economics.literCap = 1.5;

    const safeRes = calculateTrip(safeOnlyOver);
    expect(safeRes.ok).toBe(true);
    if (safeRes.ok) {
      expect(safeRes.data.exactCapChecks[0].isOver).toBe(false);
      expect(safeRes.data.exactCapChecks[0].isHardBlock).toBe(false);
      expect(safeRes.data.safeCapChecks[0].isOver).toBe(true);
      expect(safeRes.data.safeCapChecks[0].isHardBlock).toBe(false);
      expect(safeRes.data.isHardBlocked).toBe(false);
      expect(safeRes.data.warnings.some((w) => w.startsWith("Advisory"))).toBe(
        true,
      );
      assertAllOutputsRoundedTo2Decimals(safeRes.data);
    }
  });

  it("converts pesoCap using post-rebate price and picks the stricter cap", () => {
    const input = makeBaseTrip();
    // Effective price = 65 * 0.97 = 63.05 PHP/L
    // pesoCap = 126.10 -> 2.00 L available; literCap = 4.00 -> peso governs
    input.economics.pesoCap = 126.1;
    input.economics.literCap = 4.0;

    const pesoGoverns = calculateTrip(input);
    expect(pesoGoverns.ok).toBe(true);
    if (pesoGoverns.ok) {
      expect(pesoGoverns.data.governingCapType).toBe("peso");
      // 2.00 * 10.3 = 20.6
      expect(pesoGoverns.data.maxReachableKm).toBe(20.6);
      // ((2.00 - 1.0) / 1.10) * 10.3 = 9.3636... -> 9.36
      expect(pesoGoverns.data.maxSafeReachableKm).toBe(9.36);
      assertAllOutputsRoundedTo2Decimals(pesoGoverns.data);
    }

    const literGovernsInput = makeBaseTrip();
    literGovernsInput.economics.pesoCap = 300; // ~4.76 L
    literGovernsInput.economics.literCap = 3.0;
    const literGoverns = calculateTrip(literGovernsInput);
    expect(literGoverns.ok).toBe(true);
    if (literGoverns.ok) {
      expect(literGoverns.data.governingCapType).toBe("liter");
      assertAllOutputsRoundedTo2Decimals(literGoverns.data);
    }

    const tieInput = makeBaseTrip();
    tieInput.economics.pesoCap = 126.1; // exactly 2.00 L at 63.05
    tieInput.economics.literCap = 2.0;
    const tieRes = calculateTrip(tieInput);
    expect(tieRes.ok).toBe(true);
    if (tieRes.ok) {
      expect(tieRes.data.governingCapType).toBe("liter");
      assertAllOutputsRoundedTo2Decimals(tieRes.data);
    }
  });

  it("returns ok: false without throwing on invalid input", () => {
    const res = calculateTrip({
      ...makeBaseTrip(),
      legs: [{ distanceKm: -5, roadType: "local" }],
    });
    expect(res.ok).toBe(false);

    const nullRes = calculateTrip(null as unknown as TripInput);
    expect(nullRes.ok).toBe(false);
  });

  it("never exceeds 2 decimal places across multi-leg repeating decimals", () => {
    const res = calculateTrip({
      legs: [
        { distanceKm: 7.333, roadType: "local" },
        { distanceKm: 13.777, roadType: "bypass" },
        {
          distanceKm: 19.111,
          roadType: "expressway",
          climateOverride: { acLevel: "low", rearBlower: true },
          passengerOverride: "heavy",
        },
      ],
      climate: { acLevel: "medium", rearBlower: true },
      passengerTier: "light",
      economics: {
        pricePerLiter: 63.89,
        rebatePercent: 2.75,
        literCap: 5.55,
        pesoCap: 333.33,
      },
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      assertAllOutputsRoundedTo2Decimals(res.data);
    }
  });
});
