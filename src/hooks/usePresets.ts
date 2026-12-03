"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Preset, Result } from "@/engine/types";
import { makeId } from "@/lib/id";
import {
  addPreset,
  MAX_PRESETS,
  parsePresets,
  removePreset,
  type PresetSnapshot,
} from "@/lib/presets";
import { readPresetsRaw, savePresets, subscribePresets } from "@/lib/storage";

const STORAGE_UNAVAILABLE =
  "Could not save: browser storage is unavailable (private browsing?).";

function getServerSnapshot(): string | null {
  return null;
}

export interface UsePresetsState {
  presets: Preset[];
  isFull: boolean;
  savePreset: (name: string, snapshot: PresetSnapshot) => Result<Preset[]>;
  deletePreset: (id: string) => Result<Preset[]>;
}

/**
 * CRUD for up to MAX_PRESETS named route presets in localStorage (SSR-safe, no hydration mismatch).
 */
export function usePresets(): UsePresetsState {
  const raw = useSyncExternalStore(
    subscribePresets,
    readPresetsRaw,
    getServerSnapshot,
  );

  const presets = useMemo(() => parsePresets(raw), [raw]);

  const savePreset = useCallback(
    (name: string, snapshot: PresetSnapshot): Result<Preset[]> => {
      const current = parsePresets(readPresetsRaw());
      const added = addPreset(current, name, snapshot, Date.now(), makeId());
      if (!added.ok) {
        return added;
      }
      if (!savePresets(added.data)) {
        return {
          ok: false,
          errors: [{ field: "storage", message: STORAGE_UNAVAILABLE }],
        };
      }
      return added;
    },
    [],
  );

  const deletePreset = useCallback((id: string): Result<Preset[]> => {
    const current = parsePresets(readPresetsRaw());
    const next = removePreset(current, id);
    if (!savePresets(next)) {
      return {
        ok: false,
        errors: [{ field: "storage", message: STORAGE_UNAVAILABLE }],
      };
    }
    return { ok: true, data: next };
  }, []);

  return {
    presets,
    isFull: presets.length >= MAX_PRESETS,
    savePreset,
    deletePreset,
  };
}
