import { describe, expect, it } from "vitest";
import { compareRoutes } from "@/engine/comparator";
import type { CompareInput } from "@/engine/types";

function makePrecisionCompareInput(
  kmA: number,
  etaA: number,
  kmB: number,
  etaB: number,
): CompareInput {
  // With national (10.3), A/C on (0), rearBlower off (0), light (0):
  // effectiveKmPerL = 10.3 km/L.
  // At pricePerLiter = 103 and rebatePercent = 0, exact cost is 10.00 PHP per km.
  return {
    routeA: {
      label: "MacArthur Hwy",
      legs: [{ distanceKm: kmA, roadType: "national" }],
      etaMinutes: etaA,
    },
    routeB: {
      label: "Bypass Route",
      legs: [{ distanceKm: kmB, roadType: "national" }],
      etaMinutes: etaB,
    },
    climate: { acLevel: "high", rearBlower: false },
    passengerTier: "light",
    economics: {
      pricePerLiter: 103,
      rebatePercent: 0,
      literCap: null,
      pesoCap: null,
    },
  };
}

describe("compareRoutes", () => {
  it("returns GO when cheaper route saves >= ₱5 and is <= 15 min slower", () => {
    // Route A: ₱100.00 (30 min), Route B: ₱88.00 (40 min) -> saves ₱12, 10 min slower
    const result = compareRoutes(makePrecisionCompareInput(10, 30, 8.8, 40));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.verdict).toBe("GO");
      expect(result.data.recommendedRoute).toBe("B");
      expect(result.data.pesoSavings).toBe(12);
      expect(result.data.etaDifferenceMinutes).toBe(10);
      expect(result.data.reason).toContain("₱12.00");
      expect(result.data.reason).toContain("10 min slower");
    }
  });

  it("returns GO when the cheaper route is also faster", () => {
    // Route A: ₱120.00 (50 min), Route B: ₱105.00 (35 min) -> saves ₱15, 15 min faster
    const result = compareRoutes(makePrecisionCompareInput(12, 50, 10.5, 35));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.verdict).toBe("GO");
      expect(result.data.recommendedRoute).toBe("B");
      expect(result.data.pesoSavings).toBe(15);
      expect(result.data.etaDifferenceMinutes).toBe(-15);
      expect(result.data.reason).toContain("₱15.00");
      expect(result.data.reason).toContain("15 min faster");
    }
  });

  it("returns TOSS_UP when peso savings are below ₱5", () => {
    // Route A: ₱100.00 (30 min), Route B: ₱95.01 (25 min) -> saves ₱4.99 < ₱5
    const result = compareRoutes(makePrecisionCompareInput(10, 30, 9.501, 25));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.verdict).toBe("TOSS_UP");
      expect(result.data.recommendedRoute).toBeNull();
      expect(result.data.pesoSavings).toBe(4.99);
      expect(result.data.reason).toContain("₱4.99");
      expect(result.data.reason).toContain("5 min faster");
    }
  });

  it("returns TOSS_UP when savings >= ₱5 but ETA penalty exceeds 15 min", () => {
    // Route A: ₱100.00 (30 min), Route B: ₱80.00 (46 min) -> saves ₱20, 16 min slower
    const result = compareRoutes(makePrecisionCompareInput(10, 30, 8, 46));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.verdict).toBe("TOSS_UP");
      expect(result.data.recommendedRoute).toBeNull();
      expect(result.data.pesoSavings).toBe(20);
      expect(result.data.etaDifferenceMinutes).toBe(16);
      expect(result.data.reason).toContain("₱20.00");
      expect(result.data.reason).toContain("16 min slower");
    }
  });

  it("returns GO on exact boundary: pesoSavings === 5 and etaPenalty === 15", () => {
    // Route A: ₱100.00 (30 min), Route B: ₱95.00 (45 min) -> saves ₱5.00, 15 min slower
    const result = compareRoutes(makePrecisionCompareInput(10, 30, 9.5, 45));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.verdict).toBe("GO");
      expect(result.data.recommendedRoute).toBe("B");
      expect(result.data.pesoSavings).toBe(5);
      expect(result.data.etaDifferenceMinutes).toBe(15);
    }
  });

  it("returns TOSS_UP with recommendedRoute null when costs are equal", () => {
    const result = compareRoutes(makePrecisionCompareInput(10, 30, 10, 42));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.verdict).toBe("TOSS_UP");
      expect(result.data.recommendedRoute).toBeNull();
      expect(result.data.pesoSavings).toBe(0);
      expect(result.data.etaDifferenceMinutes).toBe(12);
      expect(result.data.reason).toContain("₱0.00");
      expect(result.data.reason).toContain("12 min");
    }
  });

  it("returns GO for Route A when Route A is cheaper after rebate", () => {
    const input = makePrecisionCompareInput(8, 25, 10, 20);
    input.economics.rebatePercent = 5;
    // Route A raw = 80 -> effective 76.00; Route B raw = 100 -> effective 95.00
    // Savings = 19.00, etaPenalty = 25 - 20 = 5 <= 15
    const result = compareRoutes(input);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.verdict).toBe("GO");
      expect(result.data.recommendedRoute).toBe("A");
      expect(result.data.pesoSavings).toBe(19);
      expect(result.data.etaDifferenceMinutes).toBe(-5);
    }
  });

  it("returns ok: false without throwing on invalid input", () => {
    const bad = makePrecisionCompareInput(10, 30, 10, 40);
    bad.routeB.etaMinutes = -1;

    const result = compareRoutes(bad);
    expect(result.ok).toBe(false);

    const nullRes = compareRoutes(null as unknown as CompareInput);
    expect(nullRes.ok).toBe(false);
  });
});
