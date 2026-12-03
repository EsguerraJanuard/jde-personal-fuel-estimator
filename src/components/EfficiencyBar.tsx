"use client";

import { useState } from "react";
import { NumberField } from "@/components/NumberField";
import {
  MAX_DASHBOARD_KM_PER_L,
  MIN_DASHBOARD_KM_PER_L,
} from "@/config/dashboard";
import { useEfficiency } from "@/hooks/useEfficiency";
import { isValidDashboardKmPerL } from "@/lib/efficiencyReading";
import { parseRequiredNumber } from "@/lib/tripForm";

const DATE_FORMATTER = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatReading(kmPerL: number): string {
  return `${Number(kmPerL.toFixed(2))} km/L`;
}

/**
 * Remembered dashboard km/L reading. Starts at the 10.3 default and only changes when you tap Update.
 * Place it outside any <form>.
 */
export function EfficiencyBar() {
  const { reading, baselineKmPerL, saveReading } = useEfficiency();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const startEdit = () => {
    setDraft(String(Number(baselineKmPerL.toFixed(2))));
    setError(undefined);
    setEditing(true);
  };

  const cancelEdit = () => {
    setError(undefined);
    setEditing(false);
  };

  const handleSave = () => {
    const value = parseRequiredNumber(draft);
    if (!isValidDashboardKmPerL(value)) {
      setError(
        `Enter your dashboard reading in km/L, between ${MIN_DASHBOARD_KM_PER_L} and ${MAX_DASHBOARD_KM_PER_L}.`,
      );
      return;
    }
    if (!saveReading(value)) {
      setError(
        "Could not save. Browser storage may be unavailable (private browsing?).",
      );
      return;
    }
    setError(undefined);
    setEditing(false);
  };

  if (editing) {
    return (
      <section
        aria-label="Dashboard efficiency"
        className="min-w-0 space-y-3 rounded-2xl border border-line bg-surface p-4"
      >
        <NumberField
          id="dashboard-kmpl"
          label="Dashboard km/L reading"
          unit="km/L"
          placeholder="e.g. 10.3"
          hint="Your car's normal average on the dashboard. Saved on this phone."
          value={draft}
          onChange={setDraft}
          error={error}
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleSave}
            className="flex min-h-12 min-w-0 flex-1 items-center justify-center rounded-xl border-2 border-fg bg-fg px-4 text-sm font-semibold text-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
          >
            Save reading
          </button>
          <button
            type="button"
            onClick={cancelEdit}
            className="min-h-12 shrink-0 rounded-xl border border-line bg-raised px-4 text-sm font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
          >
            Cancel
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Dashboard efficiency"
      className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
    >
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">Dashboard efficiency</p>
        <p className="font-mono text-xl font-bold text-fg">
          {formatReading(baselineKmPerL)}
        </p>
        <p className="text-xs text-muted break-words">
          {reading && reading.updatedAt > 0
            ? `Updated ${DATE_FORMATTER.format(reading.updatedAt)}`
            : "Default, not changed yet"}
          {" · "}Your usual driving: A/C on, 1-3 people; other roads scale from it
        </p>
      </div>
      <button
        type="button"
        onClick={startEdit}
        className="min-h-12 shrink-0 rounded-xl border border-line bg-raised px-4 text-sm font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
      >
        Update
      </button>
    </section>
  );
}
