"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BottomBar } from "@/components/BottomBar";
import { LegsEditor } from "@/components/LegsEditor";
import type { LegInput, Preset, RoadType } from "@/engine/types";
import { usePresets } from "@/hooks/usePresets";
import {
  mapValidationErrors,
  TRIP_INLINE_FIELD_PATTERN,
} from "@/lib/errorMap";
import { formatKm } from "@/lib/format";
import {
  MAX_PRESETS,
  PRESET_NAME_MAX,
  presetTotalKm,
  validatePresetName,
  validatePresetSnapshot,
  type PresetSnapshot,
} from "@/lib/presets";
import { revealFirstProblem } from "@/lib/revealProblem";
import {
  createEmptyLegForm,
  createNewLegForm,
  formLegsToInput,
  MAX_TRIP_LEGS,
  MIN_TRIP_LEGS,
  type LegFormValues,
} from "@/lib/tripForm";

type Message = { kind: "ok" | "error"; text: string } | null;

const DELETE_CONFIRM_MS = 4000;

const ROAD_LABELS: Record<RoadType, string> = {
  local: "Local",
  national: "National",
  bypass: "Bypass",
  expressway: "Expressway",
};

function describeLeg(leg: LegInput): string {
  const km = `${Number(leg.distanceKm.toFixed(2))} km`;
  if (leg.roadMix && leg.roadMix.length > 0) {
    const parts = leg.roadMix
      .map(
        (share) =>
          `${Number(share.sharePercent.toFixed(2))}% ${ROAD_LABELS[share.roadType]}`,
      )
      .join(", ");
    return `${km} · Mixed: ${parts}`;
  }
  return `${km} · ${ROAD_LABELS[leg.roadType]}`;
}

/**
 * Presets page: create a preset (name + distance and road type for each leg) and manage saved ones.
 * Saved presets are used on Estimate and Compare through the "Add a saved preset" dropdown.
 */
export function PresetsView() {
  const deleteTimerRef = useRef<number | null>(null);
  const { presets, isFull, savePreset, deletePreset } = usePresets();

  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [legs, setLegs] = useState<LegFormValues[]>(() => [
    createEmptyLegForm(),
  ]);
  const [legErrors, setLegErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<Message>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const clearDeleteTimer = () => {
    if (deleteTimerRef.current !== null) {
      window.clearTimeout(deleteTimerRef.current);
      deleteTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current !== null) {
        window.clearTimeout(deleteTimerRef.current);
        deleteTimerRef.current = null;
      }
    };
  }, []);

  const resetFeedback = () => {
    setLegErrors({});
    setNameError(undefined);
    setMessage(null);
  };

  const addLeg = () => {
    setLegs((current) =>
      current.length >= MAX_TRIP_LEGS
        ? current
        : [...current, createNewLegForm()],
    );
    resetFeedback();
  };

  const removeLeg = (index: number) => {
    setLegs((current) =>
      current.length <= MIN_TRIP_LEGS
        ? current
        : current.filter((_, i) => i !== index),
    );
    resetFeedback();
  };

  const updateLeg = (index: number, patch: Partial<LegFormValues>) => {
    setLegs((current) =>
      current.map((leg, i) => (i === index ? { ...leg, ...patch } : leg)),
    );
    resetFeedback();
  };

  const handleSave = () => {
    const snapshot: PresetSnapshot = { legs: formLegsToInput(legs) };
    const nameCheck = validatePresetName(name, presets);
    const legsCheck = validatePresetSnapshot(snapshot);

    if (!nameCheck.ok || !legsCheck.ok) {
      const mapped = legsCheck.ok
        ? {
            errorsByField: {} as Record<string, string>,
            unmappedErrors: [] as string[],
          }
        : mapValidationErrors(legsCheck.errors, TRIP_INLINE_FIELD_PATTERN);
      setNameError(nameCheck.ok ? undefined : nameCheck.errors[0]?.message);
      setLegErrors(mapped.errorsByField);
      setMessage(
        mapped.unmappedErrors.length > 0
          ? { kind: "error", text: mapped.unmappedErrors[0] }
          : null,
      );
      revealFirstProblem(false);
      return;
    }

    const result = savePreset(name, snapshot);
    if (!result.ok) {
      setMessage({
        kind: "error",
        text: result.errors[0]?.message ?? "Could not save preset.",
      });
      revealFirstProblem(false);
      return;
    }

    setName("");
    setLegs([createEmptyLegForm()]);
    setLegErrors({});
    setNameError(undefined);
    setMessage({ kind: "ok", text: `Saved "${result.data[0].name}".` });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    handleSave();
  };

  const handleDelete = (preset: Preset) => {
    if (pendingDeleteId === preset.id) {
      clearDeleteTimer();
      const result = deletePreset(preset.id);
      setPendingDeleteId(null);
      setMessage(
        result.ok
          ? { kind: "ok", text: `Deleted "${preset.name}".` }
          : {
              kind: "error",
              text: result.errors[0]?.message ?? "Could not delete preset.",
            },
      );
      return;
    }

    clearDeleteTimer();
    setPendingDeleteId(preset.id);
    deleteTimerRef.current = window.setTimeout(() => {
      deleteTimerRef.current = null;
      setPendingDeleteId(null);
    }, DELETE_CONFIRM_MS);
  };

  return (
    <>
      <div className="min-w-0 space-y-6">
        <form noValidate onSubmit={handleSubmit} className="min-w-0 space-y-5">
          <div className="space-y-1.5">
            <label
              htmlFor="preset-name"
              className="block text-sm font-medium text-fg"
            >
              Preset name
            </label>
            <input
              id="preset-name"
              type="text"
              value={name}
              maxLength={PRESET_NAME_MAX}
              autoComplete="off"
              placeholder="e.g. Home to Subic"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? "preset-name-error" : undefined}
              onChange={(event) => {
                setName(event.target.value);
                setNameError(undefined);
              }}
              className={`h-12 w-full min-w-0 rounded-xl border bg-raised px-3 text-base text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-fg ${
                nameError ? "border-fg" : "border-line focus:border-fg"
              }`}
            />
            {nameError ? (
              <p
                id="preset-name-error"
                className="text-sm font-bold text-danger break-words"
              >
                {nameError}
              </p>
            ) : null}
          </div>

          <LegsEditor
            legs={legs}
            errorsByField={legErrors}
            idPrefix="preset"
            fieldPrefix="legs"
            onAdd={addLeg}
            onRemove={removeLeg}
            onUpdate={updateLeg}
            heading="Legs"
            headingId="preset-legs-heading"
          />

          {isFull ? (
            <p className="text-sm text-warn break-words">
              Preset limit reached ({MAX_PRESETS}). Delete one to save another.
            </p>
          ) : (
            <p className="text-xs text-muted break-words">
              {presets.length} / {MAX_PRESETS} saved. A preset keeps only
              distances and road types. Passengers and A/C are not saved.
            </p>
          )}

          <div role="status" aria-live="polite">
            {message ? (
              <p
                className={`text-sm break-words ${
                  message.kind === "ok" ? "text-go" : "font-bold text-danger"
                }`}
              >
                {message.text}
              </p>
            ) : null}
          </div>

          <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 -mx-1 rounded-2xl bg-bg p-1">
            <button
              type="submit"
              disabled={isFull}
              className="flex h-12 w-full items-center justify-center rounded-xl border-2 border-fg bg-fg px-5 text-base font-bold text-bg transition-opacity active:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
            >
              Save preset
            </button>
          </div>
        </form>

        <section aria-labelledby="preset-list-heading" className="space-y-3">
          <h2
            id="preset-list-heading"
            className="text-base font-semibold text-fg"
          >
            Saved presets
          </h2>
          <p className="text-xs text-muted break-words">
            To use one, go to Estimate or Compare and pick it under &ldquo;Add
            a saved preset&rdquo; below + Add Leg.
          </p>

          {presets.length === 0 ? (
            <p className="text-sm text-muted">No presets yet.</p>
          ) : (
            <ul className="space-y-3">
              {presets.map((preset) => {
                const confirming = pendingDeleteId === preset.id;
                return (
                  <li
                    key={preset.id}
                    className="min-w-0 space-y-3 rounded-2xl border border-line bg-surface p-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold text-fg break-words">
                        {preset.name}
                      </p>
                      <p className="text-xs text-muted">
                        {preset.legs.length}{" "}
                        {preset.legs.length === 1 ? "leg" : "legs"} &middot;{" "}
                        {formatKm(presetTotalKm(preset))}
                      </p>
                      <ul className="space-y-0.5 text-xs text-muted">
                        {preset.legs.map((leg, index) => (
                          <li key={index} className="break-words">
                            {index + 1}. {describeLeg(leg)}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(preset)}
                      aria-label={
                        confirming
                          ? `Confirm delete ${preset.name}`
                          : `Delete ${preset.name}`
                      }
                      className={`min-h-11 w-full rounded-xl border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg ${
                        confirming
                          ? "border-fg bg-fg text-bg"
                          : "border-line text-fg"
                      }`}
                    >
                      {confirming ? "Confirm delete" : "Delete"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <BottomBar activeTab="presets" />
    </>
  );
}
