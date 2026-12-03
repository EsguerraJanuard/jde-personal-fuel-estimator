"use client";

import { useState } from "react";
import { NumberField } from "@/components/NumberField";
import { CASHBACK_PERCENT } from "@/config/fuel";
import { formatPesos } from "@/lib/format";
import { isValidFuelPrice, type StoredFuelPrice } from "@/lib/fuelPrice";
import { parseRequiredNumber } from "@/lib/tripForm";

interface FuelPriceBarProps {
  fuel: StoredFuelPrice | null;
  onSave: (pricePerLiter: number) => boolean;
}

const DATE_FORMATTER = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/**
 * Remembered 91-octane pump price. Shows the saved price with its date and an Update button,
 * or the entry box when no price has been saved yet. Place it outside any <form>.
 */
export function FuelPriceBar({ fuel, onSave }: FuelPriceBarProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const startEdit = () => {
    setDraft(fuel ? String(fuel.pricePerLiter) : "");
    setError(undefined);
    setEditing(true);
  };

  const cancelEdit = () => {
    setError(undefined);
    setEditing(false);
  };

  const handleSave = () => {
    const value = parseRequiredNumber(draft);
    if (!isValidFuelPrice(value)) {
      setError("Enter the price per liter, for example 65.50.");
      return;
    }
    if (!onSave(value)) {
      setError(
        "Could not save. Browser storage may be unavailable (private browsing?).",
      );
      return;
    }
    setError(undefined);
    setEditing(false);
  };

  if (fuel === null || editing) {
    return (
      <section
        aria-label="Fuel price"
        className="min-w-0 space-y-3 rounded-2xl border border-line bg-surface p-4"
      >
        <NumberField
          id="fuel-price"
          label={fuel ? "New 91-octane price" : "Today's 91-octane price"}
          unit="₱/L"
          placeholder="e.g. 65.50"
          hint="Saved on this phone. Change it only when the pump price changes."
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
            Save price
          </button>
          {fuel ? (
            <button
              type="button"
              onClick={cancelEdit}
              className="min-h-12 shrink-0 rounded-xl border border-line bg-raised px-4 text-sm font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
            >
              Cancel
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Fuel price"
      className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
    >
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">91-octane price</p>
        <p className="font-mono text-xl font-bold text-fg">
          {formatPesos(fuel.pricePerLiter)}
          <span className="text-sm font-normal text-muted"> /L</span>
        </p>
        <p className="text-xs text-muted break-words">
          {fuel.updatedAt > 0
            ? `Updated ${DATE_FORMATTER.format(fuel.updatedAt)} · `
            : ""}
          results include {CASHBACK_PERCENT}% cashback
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
