"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  parseFuelPrice,
  readFuelPriceRaw,
  saveFuelPrice,
  subscribeFuelPrice,
  type StoredFuelPrice,
} from "@/lib/fuelPrice";

function getServerSnapshot(): string | null {
  return null;
}

export interface UseFuelPriceState {
  fuel: StoredFuelPrice | null;
  savePrice: (pricePerLiter: number) => boolean;
}

/**
 * The remembered pump price (SSR-safe, no hydration mismatch) and a function to update it.
 */
export function useFuelPrice(): UseFuelPriceState {
  const raw = useSyncExternalStore(
    subscribeFuelPrice,
    readFuelPriceRaw,
    getServerSnapshot,
  );

  const fuel = useMemo(() => parseFuelPrice(raw), [raw]);
  const savePrice = useCallback(
    (pricePerLiter: number) => saveFuelPrice(pricePerLiter),
    [],
  );

  return { fuel, savePrice };
}
