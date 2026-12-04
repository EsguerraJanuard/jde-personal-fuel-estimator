"use client";

import { useState } from "react";
import type { Preset } from "@/engine/types";
import { usePresets } from "@/hooks/usePresets";
import { formatKm } from "@/lib/format";
import { presetTotalKm } from "@/lib/presets";
import { MAX_TRIP_LEGS } from "@/lib/tripForm";

interface PresetPickerProps {
  id: string;
  /** Adds the preset's legs. Returns false when they do not fit (a trip has at most 10 legs). */
  onPick: (preset: Preset) => boolean;
}

/**
 * Dropdown of saved presets. Picking one adds its legs to the page right away.
 */
export function PresetPicker({ id, onPick }: PresetPickerProps) {
  const { presets } = usePresets();
  const [message, setMessage] = useState<string | null>(null);
  const hasPresets = presets.length > 0;

  const handleChange = (presetId: string) => {
    const preset = presets.find((item) => item.id === presetId);
    if (!preset) {
      return;
    }
    const added = onPick(preset);
    setMessage(
      added
        ? `Added "${preset.name}".`
        : `Not enough room: a trip can have up to ${MAX_TRIP_LEGS} legs. Remove a leg first.`,
    );
  };

  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-fg">
        Add a saved preset
      </label>
      <select
        id={id}
        value=""
        disabled={!hasPresets}
        onChange={(event) => handleChange(event.target.value)}
        className="h-12 w-full min-w-0 rounded-xl border border-line bg-raised px-3 text-base text-fg focus:border-fg focus:outline-none focus:ring-2 focus:ring-fg disabled:opacity-60"
      >
        <option value="">
          {hasPresets ? "Choose a saved preset…" : "No saved presets yet"}
        </option>
        {presets.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.name} · {preset.legs.length}{" "}
            {preset.legs.length === 1 ? "leg" : "legs"} ·{" "}
            {formatKm(presetTotalKm(preset))}
          </option>
        ))}
      </select>
      <div role="status" aria-live="polite">
        {message ? (
          <p className="text-xs font-semibold text-fg break-words">{message}</p>
        ) : null}
      </div>
      {!hasPresets ? (
        <p className="text-xs text-muted">
          Create one in Presets (bottom bar).
        </p>
      ) : null}
    </div>
  );
}
