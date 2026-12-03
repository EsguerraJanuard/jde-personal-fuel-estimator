"use client";

import { ClimateControl } from "@/components/ClimateControl";
import { PassengerSelector } from "@/components/PassengerSelector";
import type { ClimateState, PassengerTier } from "@/engine/types";

interface TripDefaultsProps {
  heading: string;
  description?: string;
  climate: ClimateState;
  onClimateChange: (climate: ClimateState) => void;
  passengerTier: PassengerTier;
  onPassengerChange: (tier: PassengerTier) => void;
}

/**
 * Passengers and the A/C on/off switch, both always visible.
 */
export function TripDefaults({
  heading,
  description,
  climate,
  onClimateChange,
  passengerTier,
  onPassengerChange,
}: TripDefaultsProps) {
  return (
    <section
      aria-labelledby="defaults-heading"
      className="min-w-0 space-y-4 rounded-2xl border border-line bg-surface p-4"
    >
      <div className="space-y-1">
        <h2 id="defaults-heading" className="text-base font-semibold text-fg">
          {heading}
        </h2>
        {description ? (
          <p className="text-xs text-muted">{description}</p>
        ) : null}
      </div>

      <PassengerSelector value={passengerTier} onChange={onPassengerChange} />
      <ClimateControl climate={climate} onChange={onClimateChange} />
    </section>
  );
}
