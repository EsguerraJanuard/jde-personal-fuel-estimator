import { describe, expect, it } from "vitest";
import { calculateTrip } from "@/engine/calculator";
import { legBaseKmPerL } from "@/engine/roadMix";
import type { LegInput, RoadShare, TripInput } from "@/engine/types";
import { validateTripInput } from "@/engine/validators";
import {
  COMPARE_INLINE_FIELD_PATTERN,
  TRIP_INLINE_FIELD_PATTERN,
} from "@/lib/errorMap";
import { addPreset, parsePresets } from "@/lib/presets";
import {
  parseStoredTrip,
  STORAGE_SCHEMA_VERSION,
} from "@/lib/storage";

function makeTrip(legs: LegInput[]): TripInput {
  return {
    legs,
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

function mixedLeg(roadMix: RoadShare[], distanceKm = 10): LegInput {
  return { distanceKm, roadType: roadMix[0].roadType, roadMix };
}

function errorFields(leg: LegInput): string[] {
  const result = validateTripInput(makeTrip([leg]));
  return result.ok ? [] : result.errors.map((e) => e.field);
}

describe("legBaseKmPerL", () => {
  it("uses the configured base for a single road type", () => {
    expect(legBaseKmPerL({ roadType: "bypass" })).toBe(11.5);
    expect(legBaseKmPerL({ roadType: "local", roadMix: [] })).toBe(9.5);
  });

  it("uses the fuel-weighted (harmonic) average for a mix", () => {
    const base = legBaseKmPerL({
      roadType: "national",
      roadMix: [
        { roadType: "national", sharePercent: 50 },
        { roadType: "local", sharePercent: 50 },
      ],
    });

    expect(base).toBeCloseTo(100 / (50 / 10.3 + 50 / 9.5), 10);
    expect(base).toBeGreaterThan(9.5);
    expect(base).toBeLessThan(9.9);
  });
});

describe("calculateTrip with a mixed-road leg", () => {
  it("matches the same trip entered as two separate legs", () => {
    const mixed = calculateTrip(
      makeTrip([
        mixedLeg([
          { roadType: "national", sharePercent: 60 },
          { roadType: "local", sharePercent: 40 },
        ]),
      ]),
    );
    const split = calculateTrip(
      makeTrip([
        { distanceKm: 6, roadType: "national" },
        { distanceKm: 4, roadType: "local" },
      ]),
    );

    expect(mixed.ok).toBe(true);
    expect(split.ok).toBe(true);
    if (mixed.ok && split.ok) {
      expect(mixed.data.totalDistanceKm).toBe(split.data.totalDistanceKm);
      expect(mixed.data.exactLiters).toBe(split.data.exactLiters);
      expect(mixed.data.exactRawCost).toBe(split.data.exactRawCost);
      expect(mixed.data.exactEffectiveCost).toBe(split.data.exactEffectiveCost);
      expect(mixed.data.safeLiters).toBe(split.data.safeLiters);
      expect(mixed.data.safeEffectiveCost).toBe(split.data.safeEffectiveCost);
      expect(mixed.data.weightedAverageKmPerL).toBe(
        split.data.weightedAverageKmPerL,
      );
    }
  });

  it("reports the weighted base, penalty, efficiency and liters for the leg", () => {
    const result = calculateTrip(
      makeTrip([
        mixedLeg([
          { roadType: "national", sharePercent: 60 },
          { roadType: "local", sharePercent: 40 },
        ]),
      ]),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      const leg = result.data.legs[0];
      expect(leg.baseKmPerL).toBe(9.96);
      expect(leg.totalPenaltyFraction).toBe(0);
      expect(leg.effectiveKmPerL).toBe(9.96);
      expect(leg.liters).toBe(1);
      expect(leg.roadMix).toEqual([
        { roadType: "national", sharePercent: 60 },
        { roadType: "local", sharePercent: 40 },
      ]);
    }
  });

  it("leaves single-road legs unchanged and without a roadMix field", () => {
    const result = calculateTrip(
      makeTrip([{ distanceKm: 10, roadType: "national" }]),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.legs[0].baseKmPerL).toBe(10.3);
      expect(result.data.legs[0].effectiveKmPerL).toBe(10.3);
      expect(result.data.exactLiters).toBe(0.97);
      expect("roadMix" in result.data.legs[0]).toBe(false);
    }
  });
});

describe("road mix validation", () => {
  it("accepts a valid 3-road mix and keeps it", () => {
    const roadMix: RoadShare[] = [
      { roadType: "national", sharePercent: 50 },
      { roadType: "local", sharePercent: 30 },
      { roadType: "bypass", sharePercent: 20 },
    ];
    const result = validateTripInput(makeTrip([mixedLeg(roadMix)]));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.legs[0].roadMix).toEqual(roadMix);
    }
  });

  it("rejects fewer than 2 or more than 3 roads", () => {
    expect(
      errorFields(mixedLeg([{ roadType: "national", sharePercent: 100 }])),
    ).toContain("legs[0].roadMix");

    expect(
      errorFields(
        mixedLeg([
          { roadType: "national", sharePercent: 25 },
          { roadType: "local", sharePercent: 25 },
          { roadType: "bypass", sharePercent: 25 },
          { roadType: "expressway", sharePercent: 25 },
        ]),
      ),
    ).toContain("legs[0].roadMix");

    expect(
      errorFields({
        distanceKm: 10,
        roadType: "national",
        roadMix: "x" as unknown as RoadShare[],
      }),
    ).toContain("legs[0].roadMix");
  });

  it("rejects shares that do not add up to 100", () => {
    const result = validateTripInput(
      makeTrip([
        mixedLeg([
          { roadType: "national", sharePercent: 60 },
          { roadType: "local", sharePercent: 30 },
        ]),
      ]),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      const error = result.errors.find((e) => e.field === "legs[0].roadMix");
      expect(error?.message).toContain("100%");
    }

    expect(
      errorFields(
        mixedLeg([
          { roadType: "national", sharePercent: 33.33 },
          { roadType: "local", sharePercent: 33.33 },
          { roadType: "bypass", sharePercent: 33.33 },
        ]),
      ),
    ).toContain("legs[0].roadMix");
  });

  it("accepts shares that add up to 100 at 3 decimals", () => {
    const result = validateTripInput(
      makeTrip([
        mixedLeg([
          { roadType: "national", sharePercent: 33.333 },
          { roadType: "local", sharePercent: 33.333 },
          { roadType: "bypass", sharePercent: 33.334 },
        ]),
      ]),
    );
    expect(result.ok).toBe(true);
  });

  it("rejects duplicate road types", () => {
    expect(
      errorFields(
        mixedLeg([
          { roadType: "national", sharePercent: 50 },
          { roadType: "national", sharePercent: 50 },
        ]),
      ),
    ).toContain("legs[0].roadMix");
  });

  it("rejects zero, negative and non-numeric shares", () => {
    for (const bad of [0, -10, Number.NaN]) {
      expect(
        errorFields(
          mixedLeg([
            { roadType: "national", sharePercent: bad },
            { roadType: "local", sharePercent: 50 },
          ]),
        ),
      ).toContain("legs[0].roadMix[0].sharePercent");
    }
  });

  it("rejects an invalid road type inside the mix", () => {
    expect(
      errorFields(
        mixedLeg([
          { roadType: "national", sharePercent: 50 },
          { roadType: "dirt", sharePercent: 50 } as unknown as RoadShare,
        ]),
      ),
    ).toContain("legs[0].roadMix[1].roadType");
  });
});

describe("road mix error field paths", () => {
  it("maps mix errors inline for trip and compare forms", () => {
    expect(TRIP_INLINE_FIELD_PATTERN.test("legs[0].roadMix")).toBe(true);
    expect(TRIP_INLINE_FIELD_PATTERN.test("legs[2].roadMix[1].sharePercent")).toBe(
      true,
    );
    expect(TRIP_INLINE_FIELD_PATTERN.test("legs[0].roadMix[0].roadType")).toBe(
      true,
    );
    expect(TRIP_INLINE_FIELD_PATTERN.test("legs[0].roadMix[1]")).toBe(false);
    expect(
      COMPARE_INLINE_FIELD_PATTERN.test("routeB.legs[1].roadMix[0].sharePercent"),
    ).toBe(true);
    expect(COMPARE_INLINE_FIELD_PATTERN.test("routeA.legs[0].roadMix")).toBe(
      true,
    );
  });
});

describe("road mix persistence", () => {
  const roadMix: RoadShare[] = [
    { roadType: "national", sharePercent: 70 },
    { roadType: "expressway", sharePercent: 30 },
  ];

  it("survives a stored trip round trip", () => {
    const trip = makeTrip([mixedLeg(roadMix, 42.5)]);
    const raw = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      trip,
    });

    expect(parseStoredTrip(raw)).toEqual(trip);
  });

  it("survives saving and parsing a preset", () => {
    const added = addPreset(
      [],
      "Mixed run",
      {
        legs: [mixedLeg(roadMix, 42.5)],
      },
      100,
      "p1",
    );

    expect(added.ok).toBe(true);
    if (added.ok) {
      const raw = JSON.stringify({
        schemaVersion: STORAGE_SCHEMA_VERSION,
        presets: added.data,
      });
      expect(parsePresets(raw)[0].legs[0].roadMix).toEqual(roadMix);
    }
  });
});
