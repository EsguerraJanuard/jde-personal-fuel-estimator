"use client";

import { useEffect, useRef, useState } from "react";
import type { Preset } from "@/engine/types";
import { usePresets } from "@/hooks/usePresets";
import { formatKm } from "@/lib/format";
import {
  MAX_PRESETS,
  PRESET_NAME_MAX,
  presetTotalKm,
  type PresetSnapshot,
} from "@/lib/presets";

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
  /** Optional one-line note shown under the save buttons. */
  note?: string;
}

type Message = { kind: "ok" | "error"; text: string } | null;

const DELETE_CONFIRM_MS = 4000;

/**
 * Bottom-sheet preset manager built on the native <dialog> element (focus trap and Esc come for free).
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
  const deleteTimerRef = useRef<number | null>(null);
  const { presets, isFull, savePreset, deletePreset } = usePresets();
  const [name, setName] = useState("");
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

  const handleSave = (source: PresetSaveSource) => {
    const result = savePreset(name, source.getSnapshot());
    if (!result.ok) {
      setMessage({
        kind: "error",
        text: result.errors[0]?.message ?? "Could not save preset.",
      });
      return;
    }
    setName("");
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
      className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[85dvh] w-full max-w-md overflow-hidden rounded-t-2xl border border-b-0 border-line bg-surface p-0 text-fg backdrop:bg-black/70"
    >
      <div className="flex max-h-[85dvh] min-w-0 flex-col pb-[env(safe-area-inset-bottom)]">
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

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4">
          <section aria-label="Save a preset" className="min-w-0 space-y-3">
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
                onChange={(event) => setName(event.target.value)}
                className="h-12 w-full min-w-0 rounded-xl border border-line bg-raised px-3 text-base text-fg placeholder:text-muted focus:border-fg focus:outline-none focus:ring-2 focus:ring-fg"
              />
            </div>

            {saveSources.map((source) => (
              <button
                key={source.id}
                type="button"
                disabled={isFull}
                onClick={() => handleSave(source)}
                className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-fg bg-fg px-4 text-sm font-semibold text-bg transition-opacity disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
              >
                {source.label}
              </button>
            ))}

            {isFull ? (
              <p className="text-sm text-warn break-words">
                Preset limit reached ({MAX_PRESETS}). Delete one to save another.
              </p>
            ) : (
              <p className="text-xs text-muted break-words">
                {presets.length} / {MAX_PRESETS} saved. A preset keeps only distances and road types.
                Passengers and A/C are not saved.
              </p>
            )}

            {note ? (
              <p className="text-xs text-muted break-words">{note}</p>
            ) : null}

            <div role="status" aria-live="polite">
              {message ? (
                <p
                  className={`text-sm break-words ${
                    message.kind === "ok" ? "text-go" : "text-danger"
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
              className="text-sm font-semibold text-fg"
            >
              Saved presets
            </h3>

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
                      <div className="min-w-0">
                        <p className="font-semibold text-fg break-words">
                          {preset.name}
                        </p>
                        <p className="text-xs text-muted">
                          {preset.legs.length}{" "}
                          {preset.legs.length === 1 ? "leg" : "legs"} &middot;{" "}
                          {formatKm(presetTotalKm(preset))}
                        </p>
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
                            className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-fg bg-fg px-3 text-sm font-semibold text-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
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
                              ? "border-danger bg-danger text-bg"
                              : "border-danger text-danger"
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
