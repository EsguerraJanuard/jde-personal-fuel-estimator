import { describe, expect, it } from "vitest";
import {
  COMPARE_INLINE_FIELD_PATTERN,
  mapValidationErrors,
  TRIP_INLINE_FIELD_PATTERN,
} from "@/lib/errorMap";

describe("mapValidationErrors (trip)", () => {
  it("maps leg and economics fields inline and the rest to the summary", () => {
    const mapped = mapValidationErrors(
      [
        { field: "legs[0].distanceKm", message: "Bad distance." },
        { field: "legs[1]", message: "Penalties too high." },
        { field: "legs[2].climateOverride.acLevel", message: "Bad A/C." },
        { field: "economics.pricePerLiter", message: "Bad price." },
        { field: "legs", message: "At least one leg." },
        { field: "climate.acLevel", message: "Bad climate." },
      ],
      TRIP_INLINE_FIELD_PATTERN,
    );

    expect(Object.keys(mapped.errorsByField).sort()).toEqual([
      "economics.pricePerLiter",
      "legs[0].distanceKm",
      "legs[1]",
      "legs[2].climateOverride.acLevel",
    ]);
    expect(mapped.unmappedErrors).toEqual([
      "At least one leg.",
      "Bad climate.",
    ]);
  });

  it("keeps only the first message per field", () => {
    const mapped = mapValidationErrors(
      [
        { field: "economics.literCap", message: "First." },
        { field: "economics.literCap", message: "Second." },
      ],
      TRIP_INLINE_FIELD_PATTERN,
    );
    expect(mapped.errorsByField["economics.literCap"]).toBe("First.");
  });
});

describe("mapValidationErrors (compare)", () => {
  it("maps route fields inline and the rest to the summary", () => {
    const mapped = mapValidationErrors(
      [
        { field: "routeA.etaMinutes", message: "Bad ETA." },
        { field: "routeB.legs[1].distanceKm", message: "Bad distance." },
        { field: "routeB.legs[0]", message: "Penalties too high." },
        { field: "routeA.label", message: "Bad label." },
        { field: "economics.rebatePercent", message: "Bad rebate." },
        { field: "routeA.legs", message: "Route A needs a leg." },
        { field: "passengerTier", message: "Bad tier." },
      ],
      COMPARE_INLINE_FIELD_PATTERN,
    );

    expect(Object.keys(mapped.errorsByField).sort()).toEqual([
      "economics.rebatePercent",
      "routeA.etaMinutes",
      "routeA.label",
      "routeB.legs[0]",
      "routeB.legs[1].distanceKm",
    ]);
    expect(mapped.unmappedErrors).toEqual([
      "Route A needs a leg.",
      "Bad tier.",
    ]);
  });
});
