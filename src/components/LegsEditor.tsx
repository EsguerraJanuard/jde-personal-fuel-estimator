"use client";

import { LegRow } from "@/components/LegRow";
import { PresetPicker } from "@/components/PresetPicker";
import type { Preset } from "@/engine/types";
import {
  MAX_TRIP_LEGS,
  MIN_TRIP_LEGS,
  type LegFormValues,
} from "@/lib/tripForm";

interface LegsEditorProps {
  legs: LegFormValues[];
  errorsByField: Record<string, string>;
  /** DOM id prefix, e.g. "leg" or "routeA". */
  idPrefix: string;
  /** Error-key prefix of the legs array, e.g. "legs" or "routeA.legs". */
  fieldPrefix: string;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onUpdate: (index: number, patch: Partial<LegFormValues>) => void;
  heading: string;
  headingId: string;
  /** When given, a "saved preset" dropdown is shown under the Add Leg button. */
  onAddPreset?: (preset: Preset) => boolean;
}

/**
 * Heading, list of LegRow editors, Add Leg button and (optionally) the saved-preset dropdown.
 */
export function LegsEditor({
  legs,
  errorsByField,
  idPrefix,
  fieldPrefix,
  onAdd,
  onRemove,
  onUpdate,
  heading,
  headingId,
  onAddPreset,
}: LegsEditorProps) {
  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-base font-semibold text-fg">
          {heading}
        </h2>
        <span className="text-xs text-muted">
          {legs.length} / {MAX_TRIP_LEGS}
        </span>
      </div>

      <div className="space-y-3">
        {legs.map((leg, index) => (
          <LegRow
            key={leg.id}
            index={index}
            leg={leg}
            canRemove={legs.length > MIN_TRIP_LEGS}
            onChange={onUpdate}
            onRemove={onRemove}
            errorsByField={errorsByField}
            idPrefix={idPrefix}
            fieldPrefix={`${fieldPrefix}[${index}]`}
          />
        ))}
      </div>

      <button
        type="button"
        disabled={legs.length >= MAX_TRIP_LEGS}
        onClick={onAdd}
        className="flex min-h-12 w-full items-center justify-center rounded-xl border border-line bg-raised px-4 text-sm font-semibold text-fg transition-colors hover:border-fg disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
      >
        {legs.length >= MAX_TRIP_LEGS
          ? `Maximum ${MAX_TRIP_LEGS} legs reached`
          : "+ Add Leg"}
      </button>

      {onAddPreset ? (
        <PresetPicker id={`${idPrefix}-preset-picker`} onPick={onAddPreset} />
      ) : null}
    </section>
  );
}
