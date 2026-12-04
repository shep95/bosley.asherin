import { beforeEach, describe, expect, it, vi } from "vitest";
import { recall } from "../src/desk/api";

/** The device's copy of the last answer: shown only while it is recent enough for its source. */
describe("recall", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  });
  const keep = (src: string, ageMs: number) => store.set(`bosley:feed:${src}{}`, JSON.stringify({ ok: true, at: new Date(Date.now() - ageMs).toISOString(), data: 1 }));

  it("returns a recent answer", () => {
    keep("crypto", 60_000);
    expect(recall("crypto", "{}")?.data).toBe(1);
  });
  it("drops an answer too old for a fast-moving source, keeps one for a slow source", () => {
    keep("chain", 30 * 60_000);
    keep("wealth", 30 * 60_000);
    expect(recall("chain", "{}")).toBeUndefined();
    expect(recall("wealth", "{}")?.data).toBe(1);
  });
  it("answers nothing when nothing was kept or the copy is damaged", () => {
    expect(recall("fx", "{}")).toBeUndefined();
    store.set("bosley:feed:fx{}", "{not json");
    expect(recall("fx", "{}")).toBeUndefined();
  });
});
