import { describe, expect, it } from "vitest";
import type { CompareInput, TripInput } from "@/engine/types";
import {
  compareInputToForm,
  createCompareFormFromTrip,
  createDefaultCompareForm,
  displayRouteLabel,
  formToCompareInput,
} from "@/lib/compareForm";

describe("formToCompareInput", () => {
  it("parses comma decimals in leg distances and ETAs", () => {
    const form = createDefaultCompareForm();
    form.routeA.legs[0].distanceKm = "12,5";
    form.routeA.etaMinutes = "45,5";
    form.pricePerLiter = "65,25";

    const input = formToCompareInput(form);
    expect(input.routeA.legs[0].distanceKm).toBe(12.5);
    expect(input.routeA.etaMinutes).toBe(45.5);
    expect(input.economics.pricePerLiter).toBe(65.25);
  });

  it("turns a blank ETA or blank required field into NaN for the engine to report", () => {
    const input = formToCompareInput(createDefaultCompareForm());
    expect(Number.isNaN(input.routeA.etaMinutes)).toBe(true);
    expect(Number.isNaN(input.routeB.etaMinutes)).toBe(true);
    expect(Number.isNaN(input.routeA.legs[0].distanceKm)).toBe(true);
    expect(Number.isNaN(input.economics.pricePerLiter)).toBe(true);
  });

  it("omits a blank label and trims a provided one", () => {
    const form = createDefaultCompareForm();
    form.routeA.label = "   ";
    form.routeB.label = "  MacArthur Hwy  ";

    const input = formToCompareInput(form);
    expect("label" in input.routeA).toBe(false);
    expect(input.routeB.label).toBe("MacArthur Hwy");
  });

  it("converts blank caps to null", () => {
    const input = formToCompareInput(createDefaultCompareForm());
    expect(input.economics.literCap).toBeNull();
    expect(input.economics.pesoCap).toBeNull();
  });
});

describe("compare form round trip", () => {
  it("round-trips a CompareInput through form strings", () => {
    const input: CompareInput = {
      routeA: {
        label: "MacArthur Hwy",
        legs: [{ distanceKm: 24.4, roadType: "national" }],
        etaMinutes: 45,
      },
      routeB: {
        legs: [
          { distanceKm: 5.2, roadType: "local" },
          {
            distanceKm: 22.8,
            roadType: "expressway",
            climateOverride: { acLevel: "high", rearBlower: true },
            passengerOverride: "heavy",
          },
        ],
        etaMinutes: 30.5,
      },
      climate: { acLevel: "medium", rearBlower: true },
      passengerTier: "heavy",
      economics: {
        pricePerLiter: 64.5,
        rebatePercent: 3,
        literCap: 4.67,
        pesoCap: null,
      },
    };

    expect(formToCompareInput(compareInputToForm(input))).toEqual(input);
  });
});

describe("createCompareFormFromTrip", () => {
  it("returns the blank defaults when there is no stored trip", () => {
    const form = createCompareFormFromTrip(null);
    expect(form.pricePerLiter).toBe("");
    expect(form.rebatePercent).toBe("0");
    expect(form.climate).toEqual({ acLevel: "high", rearBlower: false });
    expect(form.passengerTier).toBe("light");
  });

  it("prefills only the shared settings from a stored trip", () => {
    const trip: TripInput = {
      legs: [{ distanceKm: 10, roadType: "local" }],
      climate: { acLevel: "high", rearBlower: true },
      passengerTier: "heavy",
      economics: {
        pricePerLiter: 65,
        rebatePercent: 3,
        literCap: null,
        pesoCap: 300,
      },
    };

    const form = createCompareFormFromTrip(trip);
    expect(form.climate).toEqual(trip.climate);
    expect(form.passengerTier).toBe("heavy");
    expect(form.pricePerLiter).toBe("65");
    expect(form.rebatePercent).toBe("3");
    expect(form.literCap).toBe("");
    expect(form.pesoCap).toBe("300");
    expect(form.routeA.legs[0].distanceKm).toBe("");
    expect(form.routeA.etaMinutes).toBe("");
    expect(form.routeB.etaMinutes).toBe("");
  });
});

describe("displayRouteLabel", () => {
  it("falls back to the default label when blank", () => {
    expect(displayRouteLabel("routeA", "  ")).toBe("Route A");
    expect(displayRouteLabel("routeB", "")).toBe("Route B");
    expect(displayRouteLabel("routeB", " Bypass ")).toBe("Bypass");
  });
});
