const TWO_DECIMAL_FORMATTER = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const PERCENT_FORMATTER = new Intl.NumberFormat("en-PH", {
  style: "percent",
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

/**
 * Formats an already-rounded peso amount with the ₱ symbol and 2 decimal places.
 */
export function formatPesos(amount: number): string {
  return `₱${TWO_DECIMAL_FORMATTER.format(amount)}`;
}

/**
 * Formats an already-rounded peso difference with explicit +/- sign and 2 decimal places.
 */
export function formatSignedPesos(amount: number): string {
  const prefix = amount >= 0 ? "+" : "-";
  return `${prefix}₱${TWO_DECIMAL_FORMATTER.format(Math.abs(amount))}`;
}

/**
 * Formats an already-rounded liter quantity with the L suffix and 2 decimal places.
 */
export function formatLiters(liters: number): string {
  return `${TWO_DECIMAL_FORMATTER.format(liters)} L`;
}

/**
 * Formats an already-rounded liter difference with explicit +/- sign and 2 decimal places.
 */
export function formatSignedLiters(liters: number): string {
  const prefix = liters >= 0 ? "+" : "-";
  return `${prefix}${TWO_DECIMAL_FORMATTER.format(Math.abs(liters))} L`;
}

/**
 * Formats an already-rounded distance in kilometers with 2 decimal places.
 */
export function formatKm(km: number): string {
  return `${TWO_DECIMAL_FORMATTER.format(km)} km`;
}

/**
 * Formats an already-rounded efficiency value in km/L with 2 decimal places.
 */
export function formatKmPerL(kmPerL: number): string {
  return `${TWO_DECIMAL_FORMATTER.format(kmPerL)} km/L`;
}

/**
 * Formats a penalty fraction (e.g., 0.11) as a percentage string (up to 1 decimal).
 */
export function formatPenaltyPercent(fraction: number): string {
  return PERCENT_FORMATTER.format(fraction);
}

/**
 * Formats a penalty fraction as a label: "0%" for zero, otherwise "-8%" style.
 */
export function formatPenaltyLabel(fraction: number): string {
  return fraction === 0 ? "0%" : `-${PERCENT_FORMATTER.format(fraction)}`;
}
