"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { BASELINE_KM_PER_L } from "@/config/dashboard";
import {
  parseEfficiency,
  readEfficiencyRaw,
  saveEfficiency,
  subscribeEfficiency,
  type StoredEfficiency,
} from "@/lib/efficiencyReading";

function getServerSnapshot(): string | null {
  return null;
}

export interface UseEfficiencyState {
  /** The saved reading, or null when it has never been changed. */
  reading: StoredEfficiency | null;
  /** The reading the engine uses: the saved one, or the 10.3 km/L default. */
  baselineKmPerL: number;
  saveReading: (kmPerL: number) => boolean;
}

/**
 * The remembered dashboard km/L reading (SSR-safe, no hydration mismatch) and a function to update it.
 */
export function useEfficiency(): UseEfficiencyState {
  const raw = useSyncExternalStore(
    subscribeEfficiency,
    readEfficiencyRaw,
    getServerSnapshot,
  );

  const reading = useMemo(() => parseEfficiency(raw), [raw]);
  const saveReading = useCallback(
    (kmPerL: number) => saveEfficiency(kmPerL),
    [],
  );

  return {
    reading,
    baselineKmPerL: reading?.kmPerL ?? BASELINE_KM_PER_L,
    saveReading,
  };
}
