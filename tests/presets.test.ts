import { afterEach, describe, expect, it, vi } from "vitest";
import type { Preset } from "@/engine/types";
import {
  addPreset,
  MAX_PRESETS,
  parsePresets,
  PRESET_NAME_MAX,
  presetTotalKm,
  removePreset,
  type PresetSnapshot,
} from "@/lib/presets";
import {
  PRESETS_STORAGE_KEY,
  readPresetsRaw,
  savePresets,
  STORAGE_SCHEMA_VERSION,
} from "@/lib/storage";

function makePreset(i: number): Preset {
  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    id: `id-${i}`,
    name: `Preset ${i}`,
    legs: [{ distanceKm: 10 + i, roadType: "local" }],
    createdAt: i,
  };
}

function makeSnapshot(): PresetSnapshot {
  return {
    legs: [
      { distanceKm: 12.5, roadType: "national" },
      {
        distanceKm: 20,
        roadType: "expressway",
        climateOverride: { acLevel: "off" },
        passengerOverride: "heavy",
      },
    ],
  };
}

function wrap(
  presets: unknown[],
  schemaVersion: number = STORAGE_SCHEMA_VERSION,
): string {
  return JSON.stringify({ schemaVersion, presets });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parsePresets", () => {
  it("returns [] for null or blank input", () => {
    expect(parsePresets(null)).toEqual([]);
    expect(parsePresets("")).toEqual([]);
    expect(parsePresets("   ")).toEqual([]);
  });

  it("returns [] for malformed JSON and non-object payloads", () => {
    expect(parsePresets("{not json")).toEqual([]);
    expect(parsePresets("[]")).toEqual([]);
    expect(parsePresets('"text"')).toEqual([]);
    expect(parsePresets("null")).toEqual([]);
  });

  it("returns [] on schemaVersion mismatch or a missing presets array", () => {
    expect(
      parsePresets(wrap([makePreset(1)], STORAGE_SCHEMA_VERSION + 1)),
    ).toEqual([]);
    expect(
      parsePresets(JSON.stringify({ schemaVersion: STORAGE_SCHEMA_VERSION })),
    ).toEqual([]);
  });

  it("drops invalid entries and keeps valid ones, newest first", () => {
    const raw = wrap([
      makePreset(1),
      { ...makePreset(2), legs: [] },
      { ...makePreset(3), schemaVersion: 99 },
      { ...makePreset(4), name: "   " },
      "junk",
      null,
      { ...makePreset(5), createdAt: "now" },
      makePreset(6),
    ]);

    expect(parsePresets(raw).map((p) => p.id)).toEqual(["id-6", "id-1"]);
  });

  it("returns at most 10 presets, newest first", () => {
    const entries = Array.from({ length: 12 }, (_, idx) => makePreset(idx + 1));
    const parsed = parsePresets(wrap(entries));

    expect(parsed).toHaveLength(MAX_PRESETS);
    expect(parsed[0].createdAt).toBe(12);
    expect(parsed[MAX_PRESETS - 1].createdAt).toBe(3);
  });

  it("drops duplicate ids", () => {
    const parsed = parsePresets(wrap([makePreset(1), makePreset(1)]));
    expect(parsed).toHaveLength(1);
  });

  it("accepts presets saved by older versions and strips climate, passengers and leg overrides", () => {
    const legacy = {
      ...makePreset(1),
      climate: { acLevel: "medium", rearBlower: true },
      passengerTier: "heavy",
      legs: [
        {
          distanceKm: 10,
          roadType: "local",
          climateOverride: { acLevel: "off" },
          passengerOverride: "heavy",
        },
      ],
    };

    expect(parsePresets(wrap([legacy]))).toEqual([
      {
        schemaVersion: STORAGE_SCHEMA_VERSION,
        id: "id-1",
        name: "Preset 1",
        legs: [{ distanceKm: 10, roadType: "local" }],
        createdAt: 1,
      },
    ]);
  });
});

describe("addPreset", () => {
  it("stores only distance and road type, trimmed name, newest first", () => {
    const result = addPreset(
      [makePreset(1)],
      "  Subic Run  ",
      makeSnapshot(),
      5000,
      "new-id",
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toHaveLength(2);
      expect(result.data[0]).toEqual({
        schemaVersion: STORAGE_SCHEMA_VERSION,
        id: "new-id",
        name: "Subic Run",
        legs: [
          { distanceKm: 12.5, roadType: "national" },
          { distanceKm: 20, roadType: "expressway" },
        ],
        createdAt: 5000,
      });
      expect("climate" in result.data[0]).toBe(false);
      expect("passengerTier" in result.data[0]).toBe(false);
      expect(result.data[1].id).toBe("id-1");
    }
  });

  it("keeps a mixed-road split", () => {
    const roadMix = [
      { roadType: "national" as const, sharePercent: 60 },
      { roadType: "local" as const, sharePercent: 40 },
    ];
    const result = addPreset(
      [],
      "Mixed",
      { legs: [{ distanceKm: 30, roadType: "national", roadMix }] },
      1,
      "m",
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data[0].legs[0].roadMix).toEqual(roadMix);
    }
  });

  it("enforces name rules (empty, too long, exactly 40 allowed)", () => {
    const empty = addPreset([], "   ", makeSnapshot(), 1, "a");
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.errors[0].field).toBe("name");
    }

    const tooLong = addPreset(
      [],
      "x".repeat(PRESET_NAME_MAX + 1),
      makeSnapshot(),
      1,
      "b",
    );
    expect(tooLong.ok).toBe(false);

    const exact = addPreset(
      [],
      "x".repeat(PRESET_NAME_MAX),
      makeSnapshot(),
      1,
      "c",
    );
    expect(exact.ok).toBe(true);
  });

  it("rejects duplicate names case-insensitively", () => {
    const existing: Preset[] = [{ ...makePreset(1), name: "Home Run" }];
    const result = addPreset(existing, "  home run ", makeSnapshot(), 2, "x");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0].field).toBe("name");
    }
  });

  it("enforces the 10 preset limit", () => {
    const existing = Array.from({ length: MAX_PRESETS }, (_, idx) =>
      makePreset(idx + 1),
    );
    const result = addPreset(existing, "One more", makeSnapshot(), 99, "x");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0].field).toBe("presets");
    }
  });

  it("rejects an invalid snapshot with the engine's field error", () => {
    const result = addPreset(
      [],
      "Bad legs",
      { legs: [{ distanceKm: Number.NaN, roadType: "local" }] },
      1,
      "x",
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.field === "legs[0].distanceKm")).toBe(
        true,
      );
    }
  });
});

describe("removePreset", () => {
  it("removes by id and leaves the others untouched", () => {
    const existing = [makePreset(1), makePreset(2), makePreset(3)];
    expect(removePreset(existing, "id-2").map((p) => p.id)).toEqual([
      "id-1",
      "id-3",
    ]);
    expect(removePreset(existing, "missing")).toHaveLength(3);
  });
});

describe("preset round trip and helpers", () => {
  it("survives serialization and parsing", () => {
    const added = addPreset([], "Home", makeSnapshot(), 100, "p1");
    expect(added.ok).toBe(true);
    if (added.ok) {
      const raw = JSON.stringify({
        schemaVersion: STORAGE_SCHEMA_VERSION,
        presets: added.data,
      });
      expect(parsePresets(raw)).toEqual(added.data);
    }
  });

  it("sums leg distances with presetTotalKm", () => {
    expect(presetTotalKm(makePreset(1))).toBe(11);

    const added = addPreset([], "Two legs", makeSnapshot(), 1, "p");
    expect(added.ok).toBe(true);
    if (added.ok) {
      expect(presetTotalKm(added.data[0])).toBe(32.5);
    }
  });
});

describe("preset localStorage helpers", () => {
  it("saves and reads presets through localStorage", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    expect(savePresets([makePreset(1), makePreset(2)])).toBe(true);
    expect(store.has(PRESETS_STORAGE_KEY)).toBe(true);
    expect(parsePresets(readPresetsRaw()).map((p) => p.id)).toEqual([
      "id-2",
      "id-1",
    ]);
  });

  it("never throws when localStorage access throws (Safari private mode)", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("SecurityError");
        },
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    expect(savePresets([makePreset(1)])).toBe(false);
    expect(readPresetsRaw()).toBeNull();
  });
});
