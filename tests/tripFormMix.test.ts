import { describe, expect, it } from "vitest";
import { calculateTrip } from "@/engine/calculator";
import type { TripInput } from "@/engine/types";
import {
  addMixPart,
  createDefaultTripForm,
  createEmptyLegForm,
  disableMix,
  enableMix,
  formLegsToInput,
  formToTripInput,
  mixRemainder,
  removeMixPart,
  tripInputToForm,
  type MixPartForm,
} from "@/lib/tripForm";

describe("mix form helpers", () => {
  it("enableMix starts a 2-road mix from the leg's current road", () => {
    const leg = enableMix(createEmptyLegForm("a"));
    expect(leg.mix).toEqual([
      { roadType: "national", sharePercent: "50" },
      { roadType: "local", sharePercent: "" },
    ]);
  });

  it("disableMix returns to a single road using the first road of the mix", () => {
    const mixed = enableMix({ ...createEmptyLegForm("a"), roadType: "bypass" });
    const single = disableMix(mixed);
    expect(single.mix).toBeNull();
    expect(single.roadType).toBe("bypass");
  });

  it("mixRemainder is 100 minus the typed shares", () => {
    expect(
      mixRemainder([
        { roadType: "national", sharePercent: "60" },
        { roadType: "local", sharePercent: "" },
      ]),
    ).toBe(40);
    expect(
      mixRemainder([
        { roadType: "national", sharePercent: "50" },
        { roadType: "local", sharePercent: "30" },
        { roadType: "bypass", sharePercent: "" },
      ]),
    ).toBe(20);
    expect(
      mixRemainder([
        { roadType: "national", sharePercent: "120" },
        { roadType: "local", sharePercent: "" },
      ]),
    ).toBe(-20);
    expect(
      Number.isNaN(
        mixRemainder([
          { roadType: "national", sharePercent: "" },
          { roadType: "local", sharePercent: "" },
        ]),
      ),
    ).toBe(true);
  });

  it("addMixPart splits the remainder and picks an unused road", () => {
    const start = enableMix(createEmptyLegForm("a")).mix as MixPartForm[];
    const three = addMixPart(start);

    expect(three).toEqual([
      { roadType: "national", sharePercent: "50" },
      { roadType: "local", sharePercent: "25" },
      { roadType: "bypass", sharePercent: "" },
    ]);
    expect(mixRemainder(three)).toBe(25);
    expect(addMixPart(three)).toHaveLength(3);
  });

  it("removeMixPart never goes below 2 roads", () => {
    const three: MixPartForm[] = [
      { roadType: "national", sharePercent: "50" },
      { roadType: "local", sharePercent: "30" },
      { roadType: "bypass", sharePercent: "" },
    ];
    const two = removeMixPart(three, 1);
    expect(two.map((p) => p.roadType)).toEqual(["national", "bypass"]);
    expect(removeMixPart(two, 0)).toHaveLength(2);
  });
});

describe("mixed legs to engine input", () => {
  it("builds roadMix with the last share as the remainder", () => {
    const leg = {
      ...createEmptyLegForm("a"),
      distanceKm: "45",
      mix: [
        { roadType: "national" as const, sharePercent: "60" },
        { roadType: "local" as const, sharePercent: "" },
      ],
    };

    expect(formLegsToInput([leg])[0]).toEqual({
      distanceKm: 45,
      roadType: "national",
      roadMix: [
        { roadType: "national", sharePercent: 60 },
        { roadType: "local", sharePercent: 40 },
      ],
    });
  });

  it("uses the road with the largest share as the fallback roadType", () => {
    const leg = {
      ...createEmptyLegForm("a"),
      distanceKm: "10",
      mix: [
        { roadType: "national" as const, sharePercent: "30" },
        { roadType: "local" as const, sharePercent: "" },
      ],
    };
    expect(formLegsToInput([leg])[0].roadType).toBe("local");
  });

  it("does not add a roadMix field to single-road legs", () => {
    const input = formLegsToInput([createEmptyLegForm("a")])[0];
    expect("roadMix" in input).toBe(false);
  });

  it("produces engine errors on the right fields for blank or too-large shares", () => {
    const form = createDefaultTripForm();
    form.pricePerLiter = "65";

    form.legs[0] = {
      ...form.legs[0],
      distanceKm: "10",
      mix: [
        { roadType: "national", sharePercent: "" },
        { roadType: "local", sharePercent: "" },
      ],
    };
    const blank = calculateTrip(formToTripInput(form));
    expect(blank.ok).toBe(false);
    if (!blank.ok) {
      expect(blank.errors.map((e) => e.field)).toContain(
        "legs[0].roadMix[0].sharePercent",
      );
    }

    form.legs[0] = {
      ...form.legs[0],
      mix: [
        { roadType: "national", sharePercent: "120" },
        { roadType: "local", sharePercent: "" },
      ],
    };
    const tooBig = calculateTrip(formToTripInput(form));
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) {
      expect(tooBig.errors.map((e) => e.field)).toContain(
        "legs[0].roadMix[1].sharePercent",
      );
    }
  });

  it("calculates a valid mixed form end to end", () => {
    const form = createDefaultTripForm();
    form.pricePerLiter = "65";
    form.rebatePercent = "3";
    form.legs[0] = {
      ...form.legs[0],
      distanceKm: "10",
      mix: [
        { roadType: "national", sharePercent: "60" },
        { roadType: "local", sharePercent: "" },
      ],
    };

    const result = calculateTrip(formToTripInput(form));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.legs[0].liters).toBe(1);
    }
  });
});

describe("mixed legs round trip", () => {
  it("round-trips 2-road and 3-road mixes through form strings", () => {
    const trip: TripInput = {
      legs: [
        {
          distanceKm: 45,
          roadType: "national",
          roadMix: [
            { roadType: "national", sharePercent: 50 },
            { roadType: "local", sharePercent: 30 },
            { roadType: "bypass", sharePercent: 20 },
          ],
        },
        {
          distanceKm: 12.5,
          roadType: "bypass",
          roadMix: [
            { roadType: "local", sharePercent: 33.333 },
            { roadType: "national", sharePercent: 33.333 },
            { roadType: "bypass", sharePercent: 33.334 },
          ],
        },
        { distanceKm: 8, roadType: "local" },
      ],
      climate: { acLevel: "medium", rearBlower: false },
      passengerTier: "light",
      economics: {
        pricePerLiter: 64.5,
        rebatePercent: 3,
        literCap: 4.67,
        pesoCap: null,
      },
    };

    expect(formToTripInput(tripInputToForm(trip))).toEqual(trip);
  });
});
