import { describe, expect, it } from "vitest";
import { calculateTrip } from "@/engine/calculator";
import type { TripInput } from "@/engine/types";
import { withoutLegOverrides } from "@/lib/tripForm";

function makeTrip(): TripInput {
  return {
    legs: [
      {
        distanceKm: 10,
        roadType: "national",
        climateOverride: { acLevel: "off" },
        passengerOverride: "heavy",
      },
      {
        distanceKm: 20,
        roadType: "local",
        roadMix: [
          { roadType: "local", sharePercent: 60 },
          { roadType: "national", sharePercent: 40 },
        ],
      },
    ],
    climate: { acLevel: "high", rearBlower: false },
    passengerTier: "light",
    economics: {
      pricePerLiter: 65,
      rebatePercent: 1,
      literCap: null,
      pesoCap: null,
    },
    baselineKmPerL: 9.8,
  };
}

describe("withoutLegOverrides", () => {
  it("returns null for null", () => {
    expect(withoutLegOverrides(null)).toBeNull();
  });

  it("removes per-leg A/C and passenger overrides but keeps everything else", () => {
    const stripped = withoutLegOverrides(makeTrip());

    expect(stripped).toEqual({
      legs: [
        { distanceKm: 10, roadType: "national" },
        {
          distanceKm: 20,
          roadType: "local",
          roadMix: [
            { roadType: "local", sharePercent: 60 },
            { roadType: "national", sharePercent: 40 },
          ],
        },
      ],
      climate: { acLevel: "high", rearBlower: false },
      passengerTier: "light",
      economics: {
        pricePerLiter: 65,
        rebatePercent: 1,
        literCap: null,
        pesoCap: null,
      },
      baselineKmPerL: 9.8,
    });
  });

  it("does not change the trip it was given", () => {
    const trip = makeTrip();
    withoutLegOverrides(trip);

    expect(trip.legs[0].climateOverride).toEqual({ acLevel: "off" });
    expect(trip.legs[0].passengerOverride).toBe("heavy");
  });

  it("makes an old trip use the trip-wide A/C and passenger settings", () => {
    const withOverrides = calculateTrip(makeTrip());
    const stripped = withoutLegOverrides(makeTrip());

    expect(stripped).not.toBeNull();
    if (stripped === null) {
      return;
    }

    const withoutOverrides = calculateTrip(stripped);
    expect(withOverrides.ok).toBe(true);
    expect(withoutOverrides.ok).toBe(true);
    if (withOverrides.ok && withoutOverrides.ok) {
      // A/C on + 1-3 passengers burns more than the old A/C off + 4+ override.
      expect(withoutOverrides.data.exactLiters).toBeGreaterThan(
        withOverrides.data.exactLiters,
      );
    }
  });
});
