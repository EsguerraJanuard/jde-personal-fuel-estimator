import { describe, expect, it } from "vitest";
import type { TripInput } from "@/engine/types";
import {
  createDefaultTripForm,
  formToTripInput,
  parseOptionalNumber,
  parseRequiredNumber,
  tripInputToForm,
  type TripFormValues,
} from "@/lib/tripForm";

describe("tripForm numeric parsing", () => {
  it("replaces comma decimals with periods", () => {
    expect(parseRequiredNumber("12,5")).toBe(12.5);
    expect(parseOptionalNumber("  4,67 ")).toBe(4.67);
  });

  it("converts blank optional caps to null", () => {
    expect(parseOptionalNumber("")).toBeNull();
    expect(parseOptionalNumber("   ")).toBeNull();

    const defaults = createDefaultTripForm();
    const converted = formToTripInput(defaults);
    expect(converted.economics.literCap).toBeNull();
    expect(converted.economics.pesoCap).toBeNull();
  });

  it("converts blank required fields to NaN for engine validation", () => {
    expect(Number.isNaN(parseRequiredNumber(""))).toBe(true);
    expect(Number.isNaN(parseRequiredNumber("   "))).toBe(true);

    const defaults = createDefaultTripForm();
    const converted = formToTripInput(defaults);
    expect(Number.isNaN(converted.legs[0].distanceKm)).toBe(true);
    expect(Number.isNaN(converted.economics.pricePerLiter)).toBe(true);
  });
});

describe("tripForm round-trip conversions", () => {
  it("round-trips a TripInput through form strings without losing caps or overrides", () => {
    const trip: TripInput = {
      legs: [
        {
          distanceKm: 10.25,
          roadType: "local",
        },
        {
          distanceKm: 24.5,
          roadType: "expressway",
          climateOverride: { acLevel: "high", rearBlower: true },
          passengerOverride: "heavy",
        },
        {
          distanceKm: 6.75,
          roadType: "bypass",
          climateOverride: { acLevel: "off" },
        },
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

    const form = tripInputToForm(trip);
    const roundTripped = formToTripInput(form);

    expect(roundTripped).toEqual(trip);
  });

  it("preserves leg overrides and comma decimals from raw form input", () => {
    const rawForm: TripFormValues = {
      legs: [
        {
          id: "leg-0",
          distanceKm: "15,75",
          roadType: "bypass",
          acOverride: "low",
          rearBlowerOverride: "on",
          passengerOverride: "heavy",
        },
      ],
      climate: { acLevel: "medium", rearBlower: false },
      passengerTier: "light",
      pricePerLiter: "65,25",
      rebatePercent: "2,5",
      literCap: "",
      pesoCap: "300,50",
    };

    const parsed = formToTripInput(rawForm);
    expect(parsed).toEqual({
      legs: [
        {
          distanceKm: 15.75,
          roadType: "bypass",
          climateOverride: { acLevel: "low", rearBlower: true },
          passengerOverride: "heavy",
        },
      ],
      climate: { acLevel: "medium", rearBlower: false },
      passengerTier: "light",
      economics: {
        pricePerLiter: 65.25,
        rebatePercent: 2.5,
        literCap: null,
        pesoCap: 300.5,
      },
    });
  });
});
