import { describe, expect, it } from "vitest";
import type { LegInput, RoadType } from "@/engine/types";
import {
  appendPresetLegs,
  createEmptyLegForm,
  isBlankLeg,
  MAX_TRIP_LEGS,
  type LegFormValues,
} from "@/lib/tripForm";

function filled(
  id: string,
  km: string,
  roadType: RoadType = "national",
): LegFormValues {
  return { ...createEmptyLegForm(id), distanceKm: km, roadType };
}

function blank(id: string): LegFormValues {
  return createEmptyLegForm(id);
}

const TWO_LEGS: LegInput[] = [
  { distanceKm: 10, roadType: "national" },
  { distanceKm: 20, roadType: "expressway" },
];
const ONE_LEG: LegInput[] = [{ distanceKm: 7, roadType: "local" }];

describe("isBlankLeg", () => {
  it("is true for an empty or whitespace distance, false once a distance or a mix exists", () => {
    expect(isBlankLeg(blank("a"))).toBe(true);
    expect(isBlankLeg({ ...blank("a"), distanceKm: "   " })).toBe(true);
    expect(isBlankLeg(filled("a", "5"))).toBe(false);
    expect(
      isBlankLeg({
        ...blank("a"),
        mix: [
          { roadType: "national", sharePercent: "50" },
          { roadType: "local", sharePercent: "" },
        ],
      }),
    ).toBe(false);
  });
});

describe("appendPresetLegs", () => {
  it("fills the blank starting leg instead of leaving it behind", () => {
    const result = appendPresetLegs([blank("leg-0")], TWO_LEGS);

    expect(result).not.toBeNull();
    expect(result?.map((leg) => leg.distanceKm)).toEqual(["10", "20"]);
    expect(result?.map((leg) => leg.roadType)).toEqual([
      "national",
      "expressway",
    ]);
  });

  it("keeps the legs already entered and adds the preset after them", () => {
    const result = appendPresetLegs([filled("a", "5")], ONE_LEG);

    expect(result?.map((leg) => leg.distanceKm)).toEqual(["5", "7"]);
    expect(result?.[1].roadType).toBe("local");
  });

  it("uses up a blank leg you just added with + Add Leg", () => {
    const result = appendPresetLegs([filled("a", "5"), blank("b")], ONE_LEG);

    expect(result).toHaveLength(2);
    expect(result?.map((leg) => leg.distanceKm)).toEqual(["5", "7"]);
  });

  it("only replaces blank legs at the end, not in the middle", () => {
    const result = appendPresetLegs([blank("a"), filled("b", "5")], ONE_LEG);

    expect(result).toHaveLength(3);
    expect(result?.[0] && isBlankLeg(result[0])).toBe(true);
  });

  it("gives the added legs fresh ids that never clash with existing ones", () => {
    const result = appendPresetLegs([filled("leg-0", "5")], TWO_LEGS);
    const ids = result?.map((leg) => leg.id) ?? [];

    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBe("leg-0");
    expect(ids.slice(1)).not.toContain("leg-0");
  });

  it("does not change the legs it was given", () => {
    const current = [filled("a", "5"), blank("b")];
    const before = JSON.stringify(current);

    appendPresetLegs(current, TWO_LEGS);

    expect(JSON.stringify(current)).toBe(before);
  });

  it("returns null when the result would have more than 10 legs", () => {
    const nine = Array.from({ length: 9 }, (_, i) => filled(`l${i}`, "1"));

    expect(appendPresetLegs(nine, ONE_LEG)).toHaveLength(MAX_TRIP_LEGS);
    expect(appendPresetLegs(nine, TWO_LEGS)).toBeNull();
    expect(appendPresetLegs([...nine, blank("x")], TWO_LEGS)).toBeNull();

    const eight = Array.from({ length: 8 }, (_, i) => filled(`l${i}`, "1"));
    expect(
      appendPresetLegs([...eight, blank("x"), blank("y")], TWO_LEGS),
    ).toHaveLength(MAX_TRIP_LEGS);
  });

  it("copies a mixed-road split into the leg as text", () => {
    const mixed: LegInput[] = [
      {
        distanceKm: 30,
        roadType: "national",
        roadMix: [
          { roadType: "national", sharePercent: 60 },
          { roadType: "local", sharePercent: 40 },
        ],
      },
    ];
    const result = appendPresetLegs([blank("a")], mixed);

    expect(result?.[0].distanceKm).toBe("30");
    expect(result?.[0].mix).toEqual([
      { roadType: "national", sharePercent: "60" },
      { roadType: "local", sharePercent: "40" },
    ]);
  });
});
