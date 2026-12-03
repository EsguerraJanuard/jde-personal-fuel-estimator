import { describe, expect, it } from "vitest";
import {
  addMixPart,
  mixAddBlockedReason,
  mixRemainder,
  removeMixPart,
  type MixPartForm,
} from "@/lib/tripForm";

function twoRoads(firstShare: string): MixPartForm[] {
  return [
    { roadType: "national", sharePercent: firstShare },
    { roadType: "local", sharePercent: "" },
  ];
}

describe("addMixPart: typed shares stay, the leftover is split equally", () => {
  it("60 / 40 becomes 60 / 20 / 20", () => {
    const result = addMixPart(twoRoads("60"));

    expect(result).toEqual([
      { roadType: "national", sharePercent: "60" },
      { roadType: "local", sharePercent: "20" },
      { roadType: "bypass", sharePercent: "" },
    ]);
    expect(mixRemainder(result)).toBe(20);
  });

  it("90 / 10 becomes 90 / 5 / 5", () => {
    const result = addMixPart(twoRoads("90"));

    expect(result[0].sharePercent).toBe("90");
    expect(result[1].sharePercent).toBe("5");
    expect(mixRemainder(result)).toBe(5);
  });

  it("98 / 2 becomes 98 / 1 / 1, the smallest split allowed", () => {
    const result = addMixPart(twoRoads("98"));

    expect(result[1].sharePercent).toBe("1");
    expect(mixRemainder(result)).toBe(1);
  });

  it("keeps fractional shares exactly and always adds up to 100", () => {
    const result = addMixPart(twoRoads("33.333"));

    expect(result[0].sharePercent).toBe("33.333");
    expect(result[1].sharePercent).toBe("33.3335");
    expect(mixRemainder(result)).toBe(33.3335);
    expect(
      33.333 + Number(result[1].sharePercent) + mixRemainder(result),
    ).toBeCloseTo(100, 9);
  });
});

describe("addMixPart: when adding is not allowed", () => {
  it("is blocked when there is not enough left (99, 100, 120) and changes nothing", () => {
    for (const first of ["99", "100", "120"]) {
      const parts = twoRoads(first);
      expect(mixAddBlockedReason(parts)).toContain("Not enough");
      expect(addMixPart(parts)).toEqual(parts);
    }
  });

  it("is blocked until the shares above are filled in", () => {
    const parts = twoRoads("");
    expect(mixAddBlockedReason(parts)).toContain("Fill in");
    expect(addMixPart(parts)).toEqual(parts);
  });

  it("is allowed as soon as there is room", () => {
    expect(mixAddBlockedReason(twoRoads("50"))).toBeNull();
    expect(mixAddBlockedReason(twoRoads("98"))).toBeNull();
  });

  it("is blocked at 3 roads", () => {
    const three = addMixPart(twoRoads("50"));

    expect(three).toHaveLength(3);
    expect(mixAddBlockedReason(three)).toContain("at most 3");
    expect(addMixPart(three)).toEqual(three);
  });
});

describe("removeMixPart", () => {
  it("hands the removed share to the last road", () => {
    const three = addMixPart(twoRoads("60"));

    expect(mixRemainder(removeMixPart(three, 1))).toBe(40);
    expect(mixRemainder(removeMixPart(three, 2))).toBe(40);
  });
});
