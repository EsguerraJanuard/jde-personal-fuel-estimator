"use client";

import { useRef, useState, type FormEvent } from "react";
import { BottomBar } from "@/components/BottomBar";
import { EfficiencyBar } from "@/components/EfficiencyBar";
import { FuelPriceBar } from "@/components/FuelPriceBar";
import { LegsEditor } from "@/components/LegsEditor";
import {
  PresetManager,
  type PresetLoadTarget,
  type PresetSaveSource,
} from "@/components/PresetManager";
import { ResultCard } from "@/components/ResultCard";
import { TripDefaults } from "@/components/TripDefaults";
import { useFuelPrice } from "@/hooks/useFuelPrice";
import { revealFirstProblem } from "@/lib/revealProblem";
import { useTrip } from "@/hooks/useTrip";
import { formLegsToInput } from "@/lib/tripForm";

/**
 * Trip estimator: remembered fuel price, legs, passengers, and a sticky Calculate button.
 */
export function TripForm() {
  const { fuel, savePrice } = useFuelPrice();
  const {
    form,
    result,
    isResultStale,
    errorsByField,
    unmappedErrors,
    addLeg,
    removeLeg,
    updateLeg,
    setClimate,
    setPassengerTier,
    loadFromPreset,
    addPresetLegs,
    calculate,
  } = useTrip(fuel?.pricePerLiter ?? null);

  const resultRef = useRef<HTMLElement | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);

  const saveSources: PresetSaveSource[] = [
    {
      id: "current",
      label: "Save current legs",
      getSnapshot: () => ({
        legs: formLegsToInput(form.legs),
      }),
    },
  ];

  const loadTargets: PresetLoadTarget[] = [{ id: "current", label: "Load" }];

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = calculate();
    if (!ok) {
      revealFirstProblem(fuel === null);
      return;
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    requestAnimationFrame(() => {
      resultRef.current?.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    });
  };

  return (
    <>
      <div className="min-w-0 space-y-5">
        <EfficiencyBar />
        <FuelPriceBar fuel={fuel} onSave={savePrice} />

        <form noValidate onSubmit={handleSubmit} className="min-w-0 space-y-5">
          {unmappedErrors.length > 0 ? (
            <div
              role="alert"
              className="min-w-0 space-y-1 rounded-2xl border border-danger bg-surface p-4"
            >
              <p className="text-sm font-semibold text-danger">
                Please check your trip inputs
              </p>
              {unmappedErrors.map((message) => (
                <p key={message} className="text-sm text-fg break-words">
                  {message}
                </p>
              ))}
            </div>
          ) : null}

          <LegsEditor
            legs={form.legs}
            errorsByField={errorsByField}
            idPrefix="leg"
            fieldPrefix="legs"
            onAdd={addLeg}
            onRemove={removeLeg}
            onUpdate={updateLeg}
            heading="Trip Legs"
            headingId="legs-heading"
            onAddPreset={addPresetLegs}
          />

          <TripDefaults
            heading="Passengers and A/C"
            climate={form.climate}
            onClimateChange={setClimate}
            passengerTier={form.passengerTier}
            onPassengerChange={setPassengerTier}
          />

          <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 -mx-1 rounded-2xl bg-bg p-1">
            <button
              type="submit"
              className="flex h-12 w-full items-center justify-center rounded-xl border-2 border-fg bg-fg px-5 text-base font-bold text-bg transition-opacity active:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
            >
              Calculate
            </button>
          </div>
        </form>

        {result ? (
          <ResultCard
            result={result}
            isStale={isResultStale}
            resultRef={resultRef}
          />
        ) : null}
      </div>

      <BottomBar
        activeTab="estimate"
        onOpenPresets={() => setPresetsOpen(true)}
        presetsOpen={presetsOpen}
      />

      <PresetManager
        open={presetsOpen}
        onClose={() => setPresetsOpen(false)}
        saveSources={saveSources}
        loadTargets={loadTargets}
        onLoad={(preset) => loadFromPreset(preset)}
      />
    </>
  );
}
