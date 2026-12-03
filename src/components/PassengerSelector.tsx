"use client";

import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/SegmentedControl";
import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import type { PassengerTier } from "@/engine/types";
import { formatPenaltyLabel } from "@/lib/format";

interface PassengerSelectorProps {
  value: PassengerTier;
  onChange: (tier: PassengerTier) => void;
}

const PASSENGER_OPTIONS: readonly SegmentedOption<PassengerTier>[] = [
  { value: "light", label: "1–3 occupants", sublabel: "your usual" },
  {
    value: "heavy",
    label: "4+ occupants",
    sublabel: `${formatPenaltyLabel(EFFICIENCY_CONFIG.passengerPenalties.heavy)} km/L`,
  },
];

/**
 * Trip-wide passenger load selector (driver included). 1-3 occupants is the usual driving
 * already reflected in the dashboard km/L.
 */
export function PassengerSelector({ value, onChange }: PassengerSelectorProps) {
  return (
    <SegmentedControl
      label="Passengers (including driver)"
      columns={2}
      options={PASSENGER_OPTIONS}
      value={value}
      onChange={onChange}
    />
  );
}
