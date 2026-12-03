"use client";

import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import type { ClimateState } from "@/engine/types";
import { formatPenaltyPercent } from "@/lib/format";

interface ClimateControlProps {
  climate: ClimateState;
  onChange: (climate: ClimateState) => void;
}

const AC_OFF_GAIN_TEXT = formatPenaltyPercent(
  Math.abs(EFFICIENCY_CONFIG.acPenalties.off),
);

/**
 * A/C is either on or off. On is the usual driving already reflected in the dashboard km/L;
 * off is a little better.
 */
export function ClimateControl({ climate, onChange }: ClimateControlProps) {
  const isOn = climate.acLevel !== "off";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      onClick={() =>
        onChange({ acLevel: isOn ? "off" : "high", rearBlower: false })
      }
      className="flex min-h-12 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
    >
      <div className="min-w-0">
        <span className="block text-sm font-medium text-fg">
          Air conditioning
        </span>
        <span className="block text-xs text-muted break-words">
          {isOn
            ? "On (your usual, already in the dashboard figure)"
            : `Off (about ${AC_OFF_GAIN_TEXT} better km/L)`}
        </span>
      </div>
      <span
        aria-hidden="true"
        className={`inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors ${
          isOn
            ? "border-fg bg-fg justify-end"
            : "border-line bg-bg justify-start"
        }`}
      >
        <span className={`h-5 w-5 rounded-full ${isOn ? "bg-bg" : "bg-muted"}`} />
      </span>
    </button>
  );
}
