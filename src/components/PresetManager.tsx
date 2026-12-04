"use client";

import { useEffect, useRef, useState } from "react";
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
import {
  createEmptyLegForm,
  createNewLegForm,
  formLegsToInput,
  legsToForm,
  MAX_TRIP_LEGS,
  MIN_TRIP_LEGS,
  type LegFormValues,
} from "@/lib/tripForm";

/**
 * A button that copies legs already entered on the page into the preset editor.
 * (The name "save source" is kept so the Estimate and Compare pages need no changes.)
 */
export interface PresetSaveSource {
  id: string;
  label: string;
  getSnapshot: () => PresetSnapshot;
}

export interface PresetLoadTarget {
  id: string;
  label: string;
}

interface PresetManagerProps {
  open: boolean;
  onClose: () => void;
  saveSources: PresetSaveSource[];
  loadTargets: PresetLoadTarget[];
  onLoad: (preset: Preset, targetId: string) => void;
  /** Optional one-line note shown above the saved presets. */
  note?: string;
}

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

function copyLabel(source: PresetSaveSource): string {
  if (source.id === "current") return "Copy the legs from this page";
  if (source.id === "A") return "Copy Route A's legs";
  if (source.id === "B") return "Copy Route B's legs";
  return source.label;
}

// Turns legs from the page into editor rows; blank (invalid) numbers become empty boxes.
function legsToEditorForm(legs: LegInput[]): LegFormValues[] {
  return legsToForm(legs)
    .slice(0, MAX_TRIP_LEGS)
    .map((leg) => ({
      ...leg,
      distanceKm: leg.distanceKm === "NaN" ? "" : leg.distanceKm,
      mix: leg.mix
        ? leg.mix.map((part) => ({
            ...part,
            sharePercent: part.sharePercent === "NaN" ? "" : part.sharePercent,
          }))
        : null,
    }));
}

/**
 * Bottom-sheet preset manager built on the native <dialog> element (focus trap and Esc come for free).
 * Create a preset right here (distance and road type for each leg), or copy legs from the page first.
 */
export function PresetManager({
  open,
  onClose,
  saveSources,
  loadTargets,
  onLoad,
  note,
}: PresetManagerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const createRef = useRef<HTMLElement | null>(null);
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
    const dialog = dialogRef.current;
    if (!dialog || typeof dialog.showModal !== "function") {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current !== null) {
        window.clearTimeout(deleteTimerRef.current);
        deleteTimerRef.current = null;
      }
    };
  }, []);

  const handleClose = () => {
    clearDeleteTimer();
    setMessage(null);
    setPendingDeleteId(null);
    onClose();
  };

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

  const handleCopy = (source: PresetSaveSource) => {
    const copied = legsToEditorForm(source.getSnapshot().legs);
    setLegs(copied.length > 0 ? copied : [createEmptyLegForm()]);
    setLegErrors({});
    setNameError(undefined);
    setMessage({ kind: "ok", text: "Legs copied. Edit them below, then save." });
  };

  // Scrolls to the first problem inside the create section and focuses it when it is a box.
  const revealProblem = () => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = createRef.current?.querySelector<HTMLElement>(
          '[aria-invalid="true"], .text-danger',
        );
        if (!target) {
          return;
        }
        if (target instanceof HTMLInputElement) {
          target.focus({ preventScroll: true });
        }
        const reduceMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        target.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "center",
        });
      });
    });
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
      revealProblem();
      return;
    }

    const result = savePreset(name, snapshot);
    if (!result.ok) {
      setMessage({
        kind: "error",
        text: result.errors[0]?.message ?? "Could not save preset.",
      });
      revealProblem();
      return;
    }

    setName("");
    setLegs([createEmptyLegForm()]);
    setLegErrors({});
    setNameError(undefined);
    setMessage({ kind: "ok", text: `Saved "${result.data[0].name}".` });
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
    <dialog
      ref={dialogRef}
      aria-labelledby="preset-sheet-title"
      onClose={handleClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[92dvh] w-full max-w-md overflow-hidden rounded-t-2xl border border-b-0 border-line bg-surface p-0 text-fg backdrop:bg-black/70"
    >
      <div className="flex max-h-[92dvh] min-w-0 flex-col pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2">
          <h2 id="preset-sheet-title" className="text-base font-semibold">
            Route Presets
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-11 min-w-11 rounded-xl border border-line bg-raised px-4 text-sm font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
          >
            Close
          </button>
        </div>

        <div className="min-h-0 flex-1 scroll-pb-48 space-y-6 overflow-y-auto overscroll-contain px-4 py-4">
          <section
            ref={createRef}
            aria-labelledby="preset-create-heading"
            className="min-w-0 space-y-4"
          >
            <h3
              id="preset-create-heading"
              className="text-base font-semibold text-fg"
            >
              Create a preset
            </h3>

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

            {saveSources.length > 0 ? (
              <div className="min-w-0 space-y-2">
                <p className="text-xs text-muted break-words">
                  Enter the legs below, or copy the ones you already entered
                  on the page:
                </p>
                <div className="flex flex-wrap gap-2">
                  {saveSources.map((source) => (
                    <button
                      key={source.id}
                      type="button"
                      onClick={() => handleCopy(source)}
                      className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-raised px-3 text-sm font-semibold text-fg transition-colors hover:border-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
                    >
                      {copyLabel(source)}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <LegsEditor
              legs={legs}
              errorsByField={legErrors}
              idPrefix="preset"
              fieldPrefix="legs"
              onAdd={addLeg}
              onRemove={removeLeg}
              onUpdate={updateLeg}
              heading="Preset legs"
              headingId="preset-legs-heading"
            />

            <button
              type="button"
              disabled={isFull}
              onClick={handleSave}
              className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-fg bg-fg px-4 text-sm font-bold text-bg transition-opacity disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
            >
              Save preset
            </button>

            {isFull ? (
              <p className="text-sm text-warn break-words">
                Preset limit reached ({MAX_PRESETS}). Delete one to save
                another.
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
          </section>

          <section aria-labelledby="preset-list-heading" className="space-y-3">
            <h3
              id="preset-list-heading"
              className="text-base font-semibold text-fg"
            >
              Saved presets
            </h3>

            {note ? (
              <p className="text-xs text-muted break-words">{note}</p>
            ) : null}

            {presets.length === 0 ? (
              <p className="text-sm text-muted">No presets yet.</p>
            ) : (
              <ul className="space-y-3">
                {presets.map((preset) => {
                  const confirming = pendingDeleteId === preset.id;
                  return (
                    <li
                      key={preset.id}
                      className="min-w-0 space-y-2 rounded-xl border border-line bg-raised p-3"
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

                      <div className="flex flex-wrap gap-2">
                        {loadTargets.map((target) => (
                          <button
                            key={target.id}
                            type="button"
                            onClick={() => {
                              onLoad(preset, target.id);
                              handleClose();
                            }}
                            className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-fg bg-fg px-3 text-sm font-bold text-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
                          >
                            {target.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleDelete(preset)}
                          aria-label={
                            confirming
                              ? `Confirm delete ${preset.name}`
                              : `Delete ${preset.name}`
                          }
                          className={`min-h-11 min-w-0 flex-1 rounded-xl border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg ${
                            confirming
                              ? "border-fg bg-fg text-bg"
                              : "border-line text-fg"
                          }`}
                        >
                          {confirming ? "Confirm delete" : "Delete"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </dialog>
  );
}
