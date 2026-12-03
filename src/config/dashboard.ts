/**
 * The dashboard km/L reading that the road-type values in efficiency.ts are based on.
 * The app scales every road type by (your dashboard reading / BASELINE_KM_PER_L), so
 * National roads use your reading as is, and the other roads scale from it.
 * Keep this equal to the National value in efficiency.ts.
 */
export const BASELINE_KM_PER_L = 10.3;

/** Lowest dashboard reading the app accepts, in km/L. */
export const MIN_DASHBOARD_KM_PER_L = 3;

/** Highest dashboard reading the app accepts, in km/L. */
export const MAX_DASHBOARD_KM_PER_L = 40;
