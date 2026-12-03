"use client";

import type { ReactNode } from "react";
import { NumberField } from "@/components/NumberField";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/SegmentedControl";
import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import { MAX_ROAD_MIX_PARTS, MIN_ROAD_MIX_PARTS } from "@/engine/roadMix";
import type { RoadType } from "@/engine/types";
import { formatKm, formatKmPerL } from "@/lib/format";
import {
  addMixPart,
  disableMix,
  enableMix,
  mixAddBlockedReason,
  mixRemainder,
  parseOptionalNumber,
  parseRequiredNumber,
  removeMixPart,
  type LegFormValues,
  type MixPartForm,
} from "@/lib/tripForm";

type RoadLayout = "single" | "mixed";

const LAYOUT_OPTIONS: readonly SegmentedOption<RoadLayout>[] = [
  { value: "single", label: "One road type" },
  { value: "mixed", label: "Mixed roads" },
];

const ROAD_ORDER: readonly RoadType[] = [
  "local",
  "national",
  "bypass",
  "expressway",
];

const ROAD_LABELS: Record<RoadType, string> = {
  local: "Local",
  national: "National",
  bypass: "Bypass",
  expressway: "Expressway",
};

interface MixEditorProps {
  mix: MixPartForm[];
  leg: LegFormValues;
  idBase: string;
  prefix: string;
  errorsByField: Record<string, string>;
  onMixChange: (mix: MixPartForm[]) => void;
}

function MixEditor({
  mix,
  leg,
  idBase,
  prefix,
  errorsByField,
  onMixChange,
}: MixEditorProps) {
  const totalKm = parseOptionalNumber(leg.distanceKm);
  const remainder = mixRemainder(mix);
  const lastIndex = mix.length - 1;
  const mixError = errorsByField[`${prefix}.roadMix`];

  const updatePart = (partIndex: number, patch: Partial<MixPartForm>) => {
    onMixChange(
      mix.map((part, i) => (i === partIndex ? { ...part, ...patch } : part)),
    );
  };

  return (
    <div className="min-w-0 space-y-3">
      <p className="text-xs text-muted break-words">
        The distance above is the whole leg. It is split by these shares, and
        the last road takes whatever is left.
      </p>

      {mixError ? (
        <p className="text-sm font-bold text-danger break-words">{mixError}</p>
      ) : null}

      {mix.map((part, partIndex) => {
        const isLast = partIndex === lastIndex;
        const roadId = `${idBase}-mix-${partIndex}-road`;
        const shareId = `${idBase}-mix-${partIndex}-share`;
        const roadError =
          errorsByField[`${prefix}.roadMix[${partIndex}].roadType`];
        const shareError =
          errorsByField[`${prefix}.roadMix[${partIndex}].sharePercent`];
        const usedElsewhere = mix
          .filter((_, i) => i !== partIndex)
          .map((other) => other.roadType);
        const shareValue = isLast
          ? remainder
          : parseRequiredNumber(part.sharePercent);
        const approxKm =
          totalKm !== null &&
          Number.isFinite(totalKm) &&
          Number.isFinite(shareValue) &&
          shareValue > 0
            ? (totalKm * shareValue) / 100
            : null;
        const remainderOk = Number.isFinite(remainder) && remainder > 0;

        return (
          <div
            key={partIndex}
            className="min-w-0 space-y-3 rounded-xl border border-line bg-bg p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={roadId} className="text-sm font-medium text-fg">
                Road {partIndex + 1}
              </label>
              {mix.length > MIN_ROAD_MIX_PARTS ? (
                <button
                  type="button"
                  onClick={() => onMixChange(removeMixPart(mix, partIndex))}
                  aria-label={`Remove road ${partIndex + 1}`}
                  className="min-h-11 min-w-11 rounded-xl border border-line bg-raised px-3 text-sm font-medium text-muted transition-colors hover:border-danger hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
                >
                  Remove
                </button>
              ) : null}
            </div>

            <select
              id={roadId}
              value={part.roadType}
              aria-invalid={Boolean(roadError)}
              onChange={(event) =>
                updatePart(partIndex, {
                  roadType: event.target.value as RoadType,
                })
              }
              className="h-12 w-full min-w-0 rounded-xl border border-line bg-raised px-3 text-base text-fg focus:border-fg focus:outline-none focus:ring-2 focus:ring-fg"
            >
              {ROAD_ORDER.map((road) => (
                <option
                  key={road}
                  value={road}
                  disabled={usedElsewhere.includes(road)}
                >
                  {ROAD_LABELS[road]} (
                  {formatKmPerL(EFFICIENCY_CONFIG.baseEfficiencyKmPerL[road])})
                </option>
              ))}
            </select>
            {roadError ? (
              <p className="text-sm font-bold text-danger break-words">{roadError}</p>
            ) : null}

            {isLast ? (
              <div className="min-w-0 space-y-1.5">
                <span className="block text-sm font-medium text-fg">
                  Share (the rest)
                </span>
                <div
                  aria-live="polite"
                  className="flex min-h-12 items-center rounded-xl border border-line bg-raised px-3"
                >
                  <span
                    className={`min-w-0 flex-1 font-mono text-base ${
                      remainderOk ? "text-fg" : "text-danger"
                    }`}
                  >
                    {Number.isFinite(remainder)
                      ? `${Number(remainder.toFixed(2))}`
                      : "-"}
                  </span>
                  <span className="ml-2 shrink-0 text-sm font-medium text-muted">
                    %
                  </span>
                </div>
                {shareError ? (
                  <p className="text-sm font-bold text-danger break-words">
                    {shareError}
                  </p>
                ) : null}
              </div>
            ) : (
              <NumberField
                id={shareId}
                label="Share of this leg"
                unit="%"
                placeholder="e.g. 60"
                value={part.sharePercent}
                onChange={(value) =>
                  updatePart(partIndex, { sharePercent: value })
                }
                error={shareError}
              />
            )}

            {approxKm !== null ? (
              <p className="text-xs text-muted">About {formatKm(approxKm)}</p>
            ) : null}
          </div>
        );
      })}

      {mix.length < MAX_ROAD_MIX_PARTS ? (
        <div className="min-w-0 space-y-1.5">
          <button
            type="button"
            disabled={mixAddBlockedReason(mix) !== null}
            onClick={() => onMixChange(addMixPart(mix))}
            className="flex min-h-11 w-full items-center justify-center rounded-xl border border-line bg-raised px-4 text-sm font-semibold text-fg transition-colors hover:border-fg disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
          >
            + Add a road type
          </button>
          {mixAddBlockedReason(mix) !== null ? (
            <p className="text-xs text-muted break-words">
              {mixAddBlockedReason(mix)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface RoadSectionProps {
  leg: LegFormValues;
  index: number;
  idBase: string;
  prefix: string;
  errorsByField: Record<string, string>;
  onChange: (index: number, patch: Partial<LegFormValues>) => void;
  /** The existing one-road-type selector, rendered when the leg is not mixed. */
  singleRoadControl: ReactNode;
}

/**
 * Road section of a leg: switch between one road type and a mixed-road split.
 */
export function RoadSection({
  leg,
  index,
  idBase,
  prefix,
  errorsByField,
  onChange,
  singleRoadControl,
}: RoadSectionProps) {
  const mix = leg.mix ?? null;
  const layout: RoadLayout = mix ? "mixed" : "single";

  const handleLayoutChange = (next: RoadLayout) => {
    if (next === layout) {
      return;
    }
    const updated = next === "mixed" ? enableMix(leg) : disableMix(leg);
    onChange(index, { mix: updated.mix ?? null, roadType: updated.roadType });
  };

  return (
    <div className="min-w-0 space-y-3">
      <SegmentedControl
        label="Roads in this leg"
        columns={2}
        options={LAYOUT_OPTIONS}
        value={layout}
        onChange={handleLayoutChange}
      />

      {mix ? (
        <MixEditor
          mix={mix}
          leg={leg}
          idBase={idBase}
          prefix={prefix}
          errorsByField={errorsByField}
          onMixChange={(nextMix) => onChange(index, { mix: nextMix })}
        />
      ) : (
        singleRoadControl
      )}
    </div>
  );
}
