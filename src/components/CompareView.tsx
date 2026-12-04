"use client";

import { useRef, useState, type FormEvent } from "react";
import { BottomBar } from "@/components/BottomBar";
import { CompareSummary } from "@/components/CompareSummary";
import { EfficiencyBar } from "@/components/EfficiencyBar";
import { FuelPriceBar } from "@/components/FuelPriceBar";
import { GoBadge } from "@/components/GoBadge";
import { LegsEditor } from "@/components/LegsEditor";
import { NumberField } from "@/components/NumberField";
import {
  PresetManager,
  type PresetLoadTarget,
  type PresetSaveSource,
} from "@/components/PresetManager";
import { TripDefaults } from "@/components/TripDefaults";
import type { Preset } from "@/engine/types";
import { useCompare } from "@/hooks/useCompare";
import { useFuelPrice } from "@/hooks/useFuelPrice";
import { revealFirstProblem } from "@/lib/revealProblem";
import {
  DEFAULT_ROUTE_LABELS,
  ROUTE_LABEL_MAX,
  type RouteFormValues,
  type RouteKey,
} from "@/lib/compareForm";
import { formLegsToInput, type LegFormValues } from "@/lib/tripForm";

interface RouteSectionProps {
  routeKey: RouteKey;
  heading: string;
  route: RouteFormValues;
  errorsByField: Record<string, string>;
  onLabelChange: (value: string) => void;
  onEtaChange: (value: string) => void;
  onAddLeg: () => void;
  onRemoveLeg: (index: number) => void;
  onUpdateLeg: (index: number, patch: Partial<LegFormValues>) => void;
  onAddPreset: (preset: Preset) => boolean;
}

function RouteSection({
  routeKey,
  heading,
  route,
  errorsByField,
  onLabelChange,
  onEtaChange,
  onAddLeg,
  onRemoveLeg,
  onUpdateLeg,
  onAddPreset,
}: RouteSectionProps) {
  const labelId = `${routeKey}-label`;
  const labelErrorId = `${labelId}-error`;
  const labelError = errorsByField[`${routeKey}.label`];

  return (
    <section
      aria-labelledby={`${routeKey}-heading`}
      className="min-w-0 space-y-4 rounded-2xl border border-line bg-bg p-3"
    >
      <h2 id={`${routeKey}-heading`} className="text-lg font-bold text-fg">
        {heading}
      </h2>

      <div className="space-y-1.5">
        <label htmlFor={labelId} className="block text-sm font-medium text-fg">
          Label (optional)
        </label>
        <input
          id={labelId}
          type="text"
          value={route.label}
          maxLength={ROUTE_LABEL_MAX}
          autoComplete="off"
          placeholder={DEFAULT_ROUTE_LABELS[routeKey]}
          aria-invalid={Boolean(labelError)}
          aria-describedby={labelError ? labelErrorId : undefined}
          onChange={(event) => onLabelChange(event.target.value)}
          className={`h-12 w-full min-w-0 rounded-xl border bg-raised px-3 text-base text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-fg ${
            labelError ? "border-danger" : "border-line focus:border-fg"
          }`}
        />
        {labelError ? (
          <p id={labelErrorId} className="text-sm font-bold text-danger break-words">
            {labelError}
          </p>
        ) : null}
      </div>

      <LegsEditor
        legs={route.legs}
        errorsByField={errorsByField}
        idPrefix={routeKey}
        fieldPrefix={`${routeKey}.legs`}
        onAdd={onAddLeg}
        onRemove={onRemoveLeg}
        onUpdate={onUpdateLeg}
        heading="Legs"
        headingId={`${routeKey}-legs-heading`}
        onAddPreset={onAddPreset}
      />

      <NumberField
        id={`${routeKey}-eta`}
        label="Estimated travel time (ETA)"
        unit="min"
        placeholder="e.g. 45"
        value={route.etaMinutes}
        onChange={onEtaChange}
        error={errorsByField[`${routeKey}.etaMinutes`]}
      />
    </section>
  );
}

/**
 * Compare page: remembered fuel price, two routes, shared passengers/A-C, GO / TOSS-UP verdict,
 * summary and per-route breakdowns.
 */
export function CompareView() {
  const { fuel, savePrice } = useFuelPrice();
  const {
    form,
    outcome,
    isResultStale,
    errorsByField,
    unmappedErrors,
    addLeg,
    removeLeg,
    updateLeg,
    setRouteLabel,
    setRouteEta,
    setClimate,
    setPassengerTier,
    loadLegsIntoRoute,
    addPresetLegsToRoute,
    calculate,
  } = useCompare(fuel?.pricePerLiter ?? null);

  const resultsRef = useRef<HTMLElement | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);

  const saveSources: PresetSaveSource[] = [
    {
      id: "A",
      label: "Save Route A",
      getSnapshot: () => ({
        legs: formLegsToInput(form.routeA.legs),
      }),
    },
    {
      id: "B",
      label: "Save Route B",
      getSnapshot: () => ({
        legs: formLegsToInput(form.routeB.legs),
      }),
    },
  ];

  const loadTargets: PresetLoadTarget[] = [
    { id: "A", label: "Load into A" },
    { id: "B", label: "Load into B" },
  ];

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
      resultsRef.current?.scrollIntoView({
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
                Please check your route inputs
              </p>
              {unmappedErrors.map((message) => (
                <p key={message} className="text-sm text-fg break-words">
                  {message}
                </p>
              ))}
            </div>
          ) : null}

          <RouteSection
            routeKey="routeA"
            heading="Route A"
            route={form.routeA}
            errorsByField={errorsByField}
            onLabelChange={(value) => setRouteLabel("routeA", value)}
            onEtaChange={(value) => setRouteEta("routeA", value)}
            onAddLeg={() => addLeg("routeA")}
            onRemoveLeg={(index) => removeLeg("routeA", index)}
            onUpdateLeg={(index, patch) => updateLeg("routeA", index, patch)}
            onAddPreset={(preset) => addPresetLegsToRoute("routeA", preset)}
          />

          <RouteSection
            routeKey="routeB"
            heading="Route B"
            route={form.routeB}
            errorsByField={errorsByField}
            onLabelChange={(value) => setRouteLabel("routeB", value)}
            onEtaChange={(value) => setRouteEta("routeB", value)}
            onAddLeg={() => addLeg("routeB")}
            onRemoveLeg={(index) => removeLeg("routeB", index)}
            onUpdateLeg={(index, patch) => updateLeg("routeB", index, patch)}
            onAddPreset={(preset) => addPresetLegsToRoute("routeB", preset)}
          />

          <TripDefaults
            heading="Shared settings"
            description="Applied to both routes."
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
              Compare routes
            </button>
          </div>
        </form>

        {outcome ? (
          <section
            ref={resultsRef}
            aria-live="polite"
            aria-label="Route comparison results"
            className="min-w-0 scroll-mt-4 space-y-4"
          >
            {isResultStale ? (
              <span className="inline-flex rounded-full border border-warn/50 bg-warn/10 px-2.5 py-1 text-xs font-medium text-warn">
                Inputs changed
              </span>
            ) : null}

            <GoBadge
              result={outcome.result}
              labelA={outcome.labelA}
              labelB={outcome.labelB}
            />

            <CompareSummary
              result={outcome.result}
              labelA={outcome.labelA}
              labelB={outcome.labelB}
            />
          </section>
        ) : null}
      </div>

      <BottomBar
        activeTab="compare"
        onOpenPresets={() => setPresetsOpen(true)}
        presetsOpen={presetsOpen}
      />

      <PresetManager
        open={presetsOpen}
        onClose={() => setPresetsOpen(false)}
        saveSources={saveSources}
        loadTargets={loadTargets}
        onLoad={(preset, targetId) =>
          loadLegsIntoRoute(targetId === "B" ? "routeB" : "routeA", preset)
        }
        note="Loading replaces only that route's legs. Shared A/C and passengers stay as they are."
      />
    </>
  );
}
