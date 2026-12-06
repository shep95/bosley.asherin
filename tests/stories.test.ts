import { describe, expect, it } from "vitest";
import { cluster, divergingClaims } from "../src/desk/server/feed-sources";

const item = (title: string, source: string, region: string) => ({ title, url: `https://example.org/${encodeURIComponent(source + title)}`, source, published: "2026-12-02T08:00:00Z", region });

describe("one event, every framing", () => {
  const pool = [
    item("Ukraine peace talks resume in Geneva as envoys report progress", "The Hindu", "Asia"),
    item("Envoys report progress at Geneva peace talks on Ukraine", "Daily Maverick", "Africa"),
    item("Geneva talks: Ukraine and Russia envoys signal progress toward peace", "CBC News", "Americas"),
    item("Japan central bank raises interest rates to highest since 2008", "The Japan Times", "Asia"),
    item("Bank of Japan lifts interest rates again", "NPR", "Americas"),
    item("Floods displace thousands in northern Nigeria", "Premium Times", "Africa"),
    item("Local football club wins regional cup", "Capital FM", "Africa"),
  ];
  it("groups the tellings of one event and keeps only what three newsrooms carry", () => {
    const out = cluster(pool);
    expect(out).toHaveLength(1);
    expect(out[0]!.tellings.map((t) => t.source).sort()).toEqual(["CBC News", "Daily Maverick", "The Hindu"]);
    expect(out[0]!.about[0]).toBe("UA");
    expect(out[0]!.regions).toBe(3);
  });
  it("never joins unrelated stories, and lists a newsroom once", () => {
    const twice = [...pool, item("Ukraine peace talks in Geneva: what envoys said about progress", "The Hindu", "Asia")];
    const out = cluster(twice, 2);
    expect(out.find((s) => s.about.includes("UA"))!.tellings).toHaveLength(3);
    expect(out.some((s) => s.tellings.some((t) => /football|Floods/.test(t.title)))).toBe(false);
  });
});

describe("claims that do not agree", () => {
  it("finds different counts of the same kind", () => {
    expect(divergingClaims(["Strike kills 12 in Gaza", "At least 30 people killed in Gaza strike", "Gaza: death toll rises to 31"])).toEqual([{ what: "dead", values: [12, 30, 31] }]);
  });
  it("stays quiet when the figures agree or are of different kinds", () => {
    expect(divergingClaims(["12 killed in blast", "Blast leaves 12 dead and 40 injured"])).toEqual([]);
  });
});
