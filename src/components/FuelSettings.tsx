"use client";

import { NumberField } from "@/components/NumberField";

interface FuelSettingsProps {
  pricePerLiter: string;
  rebatePercent: string;
  literCap: string;
  pesoCap: string;
  onChangeField: (
    field: "pricePerLiter" | "rebatePercent" | "literCap" | "pesoCap",
    value: string,
  ) => void;
  errorsByField: Record<string, string>;
}

/**
 * Fuel price, cashback rebate percentage, and optional liter/peso cap inputs.
 */
export function FuelSettings({
  pricePerLiter,
  rebatePercent,
  literCap,
  pesoCap,
  onChangeField,
  errorsByField,
}: FuelSettingsProps) {
  return (
    <section
      aria-labelledby="fuel-settings-heading"
      className="min-w-0 space-y-4 rounded-2xl border border-line bg-surface p-4"
    >
      <h2
        id="fuel-settings-heading"
        className="text-base font-semibold text-fg"
      >
        Fuel &amp; Budget
      </h2>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NumberField
          id="fuel-price"
          label="91-octane fuel price"
          unit="₱/L"
          placeholder="e.g. 65.00"
          value={pricePerLiter}
          onChange={(value) => onChangeField("pricePerLiter", value)}
          error={errorsByField["economics.pricePerLiter"]}
        />

        <NumberField
          id="fuel-rebate"
          label="Cashback / rebate"
          unit="%"
          placeholder="0"
          value={rebatePercent}
          onChange={(value) => onChangeField("rebatePercent", value)}
          error={errorsByField["economics.rebatePercent"]}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NumberField
          id="liter-cap"
          label="Liter cap (optional)"
          unit="L"
          placeholder="Optional"
          hint="Hard limit for exact trip fuel"
          value={literCap}
          onChange={(value) => onChangeField("literCap", value)}
          error={errorsByField["economics.literCap"]}
        />

        <NumberField
          id="peso-cap"
          label="Peso budget cap (optional)"
          unit="₱"
          placeholder="Optional"
          hint="Checked against post-rebate cost"
          value={pesoCap}
          onChange={(value) => onChangeField("pesoCap", value)}
          error={errorsByField["economics.pesoCap"]}
        />
      </div>
    </section>
  );
}
