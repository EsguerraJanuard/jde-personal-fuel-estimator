import type { ValidationError } from "@/engine/types";

/**
 * Field paths from validateTripInput that have a matching inline field in the Estimate page.
 */
export const TRIP_INLINE_FIELD_PATTERN =
  /^(legs\[\d+\](\.(distanceKm|roadType|passengerOverride|roadMix(\[\d+\]\.(roadType|sharePercent))?|climateOverride(\.(acLevel|rearBlower))?))?|economics\.(pricePerLiter|rebatePercent|literCap|pesoCap))$/;

/**
 * Field paths from validateCompareInput that have a matching inline field in the Compare page.
 */
export const COMPARE_INLINE_FIELD_PATTERN =
  /^(route[AB]\.(label|etaMinutes)|route[AB]\.legs\[\d+\](\.(distanceKm|roadType|passengerOverride|roadMix(\[\d+\]\.(roadType|sharePercent))?|climateOverride(\.(acLevel|rearBlower))?))?|economics\.(pricePerLiter|rebatePercent|literCap|pesoCap))$/;

export interface MappedErrors {
  errorsByField: Record<string, string>;
  unmappedErrors: string[];
}

/**
 * Splits validation errors into inline field messages (first message per field wins)
 * and unmapped messages for a summary at the top of the form.
 * The pattern must not use the global or sticky flag.
 */
export function mapValidationErrors(
  errors: ValidationError[],
  inlinePattern: RegExp,
): MappedErrors {
  const errorsByField: Record<string, string> = {};
  const unmappedErrors: string[] = [];

  for (const error of errors) {
    if (inlinePattern.test(error.field)) {
      if (!(error.field in errorsByField)) {
        errorsByField[error.field] = error.message;
      }
    } else if (!unmappedErrors.includes(error.message)) {
      unmappedErrors.push(error.message);
    }
  }

  return { errorsByField, unmappedErrors };
}
