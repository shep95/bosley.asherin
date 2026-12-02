import { describe, expect, it } from "vitest";
import { keywords, named, overlap, sidesFor } from "../src/desk/sides";

describe("the other side", () => {
  it("offers Russia's press for a Ukraine peace-talks story, then each named side", () => {
    const s = sidesFor("US envoy Jared Kushner reports ‘very positive progress’ in Ukraine peace talks", "France 24");
    expect(s.map((x) => x.iso2)).toEqual(["RU", "US", "UA"]);
    expect(s[0]!.why).toBe("other");
  });
  it("never offers the publisher's own country", () => {
    expect(sidesFor("Israel strikes Iranian targets", "The Jerusalem Post").map((x) => x.iso2)).not.toContain("IL");
  });
  it("reads US only in capitals", () => {
    expect(named("Tell us what you think")).toEqual([]);
    expect(named("US tariffs hit China")).toEqual(["US", "CN"]);
  });
  it("offers nothing for a domestic story with no other nation", () => {
    expect(sidesFor("Powerful storm pummels southern California", "The Guardian")).toEqual([]);
  });
  it("matches the same event across outlets", () => {
    const a = keywords("Kushner reports progress in Ukraine peace talks");
    expect(overlap(a, keywords("Kremlin comments on Kushner's account of the peace talks")).shared).toBeGreaterThanOrEqual(3);
    expect(overlap(a, keywords("Moscow metro opens new station")).shared).toBe(0);
  });
});
