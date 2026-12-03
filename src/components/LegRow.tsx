"use client";

import { NumberField } from "@/components/NumberField";
import { RoadSection } from "@/components/RoadMixEditor";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/SegmentedControl";
import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import type { RoadType } from "@/engine/types";
import { formatKmPerL } from "@/lib/format";
import type { LegFormValues } from "@/lib/tripForm";

interface LegRowProps {
  index: number;
  leg: LegFormValues;
  canRemove: boolean;
  onChange: (index: number, patch: Partial<LegFormValues>) => void;
  onRemove: (index: number) => void;
  errorsByField: Record<string, string>;
  /** Prefix for DOM ids so two editors can coexist on one page. Default "leg". */
  idPrefix?: string;
  /** Full error-key prefix for this leg, e.g. "routeA.legs[0]". Default `legs[${index}]`. */
  fieldPrefix?: string;
}

const ROAD_TYPE_OPTIONS: readonly SegmentedOption<RoadType>[] = [
  {
    value: "local",
    label: "Local",
    sublabel: formatKmPerL(EFFICIENCY_CONFIG.baseEfficiencyKmPerL.local),
  },
  {
    value: "national",
    label: "National",
    sublabel: formatKmPerL(EFFICIENCY_CONFIG.baseEfficiencyKmPerL.national),
  },
  {
    value: "bypass",
    label: "Bypass",
    sublabel: formatKmPerL(EFFICIENCY_CONFIG.baseEfficiencyKmPerL.bypass),
  },
  {
    value: "expressway",
    label: "Expressway",
    sublabel: formatKmPerL(EFFICIENCY_CONFIG.baseEfficiencyKmPerL.expressway),
  },
];

/**
 * Single trip leg editor: distance (km) and road type (one road, or a mixed-road split).
 * Passengers and A/C are set once for the whole trip, not per leg.
 */
export function LegRow({
  index,
  leg,
  canRemove,
  onChange,
  onRemove,
  errorsByField,
  idPrefix = "leg",
  fieldPrefix,
}: LegRowProps) {
  const prefix = fieldPrefix ?? `legs[${index}]`;
  const idBase = `${idPrefix}-${index}`;
  const legLevelError = errorsByField[prefix];

  return (
    <div className="min-w-0 space-y-4 rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex min-h-7 items-center rounded-lg bg-raised px-2.5 text-sm font-semibold text-fg">
          Leg {index + 1}
        </span>
        {canRemove ? (
          <button
            type="button"
            onClick={() => onRemove(index)}
            aria-label={`Remove Leg ${index + 1}`}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line bg-raised px-3 text-sm font-medium text-muted transition-colors hover:border-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
          >
            Remove
          </button>
        ) : null}
      </div>

      <NumberField
        id={`${idBase}-distance`}
        label="Distance"
        unit="km"
        placeholder="e.g. 12.5"
        value={leg.distanceKm}
        onChange={(value) => onChange(index, { distanceKm: value })}
        error={errorsByField[`${prefix}.distanceKm`]}
      />

      <RoadSection
        leg={leg}
        index={index}
        idBase={idBase}
        prefix={prefix}
        errorsByField={errorsByField}
        onChange={onChange}
        singleRoadControl={
          <SegmentedControl
            label="Road type"
            columns={2}
            options={ROAD_TYPE_OPTIONS}
            value={leg.roadType}
            onChange={(roadType) => onChange(index, { roadType })}
            error={errorsByField[`${prefix}.roadType`]}
            errorId={`${idBase}-road-error`}
          />
        }
      />

      {legLevelError ? (
        <p className="text-sm font-bold text-danger break-words">
          {legLevelError}
        </p>
      ) : null}
    </div>
  );
}
