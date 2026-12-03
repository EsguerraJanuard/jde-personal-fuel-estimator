import { afterEach, describe, expect, it, vi } from "vitest";
import { makeId } from "@/lib/id";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("makeId", () => {
  it("uses crypto.randomUUID when the browser provides it", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "fixed-uuid" });
    expect(makeId()).toBe("fixed-uuid");
  });

  it("builds a v4 UUID from getRandomValues when randomUUID is missing", () => {
    const realCrypto = globalThis.crypto;
    vi.stubGlobal("crypto", {
      getRandomValues: (array: Uint8Array) => realCrypto.getRandomValues(array),
    });

    const id = makeId();
    expect(id).toMatch(UUID_V4);

    const ids = new Set<string>();
    for (let i = 0; i < 1000; i += 1) {
      ids.add(makeId());
    }
    expect(ids.size).toBe(1000);
  });

  it("falls back to a timestamp id when crypto is unavailable", () => {
    vi.stubGlobal("crypto", undefined);

    expect(makeId()).toMatch(/^id-[0-9a-z]+-[0-9a-z]+$/);

    const ids = new Set<string>();
    for (let i = 0; i < 1000; i += 1) {
      ids.add(makeId());
    }
    expect(ids.size).toBe(1000);
  });
});
