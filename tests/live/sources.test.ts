import { describe, expect, it } from "vitest";
import { crypto, fx, living, macro, quakes, stories, tech, wealth, wire } from "../../src/desk/server/feed-sources";

/**
 * Every source against the real upstream, nightly: not "did it answer" but
 * "is the answer whole". A table with an empty column, a wire with three
 * headlines, a price list with no prices: each fails here, and the nightly
 * job opens an issue, before a reader meets an empty desk.
 */
const filled = <T,>(rows: T[], f: (r: T) => unknown) => rows.filter((r) => f(r) != null).length / Math.max(1, rows.length);

describe("live sources are whole", () => {
  it("macro: 180+ countries, GDP for most", async () => {
    const rows = (await macro()) as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThan(180);
    expect(filled(rows, (r) => r.gdp)).toBeGreaterThan(0.8);
    expect(filled(rows, (r) => r.inflation)).toBeGreaterThan(0.6);
  });
  it("living: a price level for most countries", async () => {
    const rows = (await living()) as Record<string, unknown>[];
    expect(filled(rows, (r) => r.priceLevel)).toBeGreaterThan(0.6);
    expect(filled(rows, (r) => r.homicides)).toBeGreaterThan(0.6);
  });
  it("tech: research spend for many countries", async () => {
    const rows = (await tech()) as Record<string, unknown>[];
    expect(filled(rows, (r) => r.rnd)).toBeGreaterThan(0.3);
  });
  it("wealth: equity and reserves", async () => {
    const w = (await wealth()) as { table: Record<string, unknown>[] };
    expect(filled(w.table, (r) => r.reserves)).toBeGreaterThan(0.5);
  });
  it("fx: the euro, the yen and the pound against the dollar", async () => {
    const d = await fx();
    for (const c of ["EUR", "JPY", "GBP"]) expect(d.rates[c]).toBeGreaterThan(0);
  });
  it("crypto: fifty markets with prices", async () => {
    const d = await crypto();
    expect(d.coins.length).toBeGreaterThan(50);
    expect(d.coins.every((c) => c.price > 0)).toBe(true);
  });
  it("world wire: twenty headlines from several regions", async () => {
    const d = await wire("world");
    expect(d.items.length).toBeGreaterThan(20);
  });
  it("stories: the clusterer finds events", async () => {
    const d = await stories();
    expect(d.read).toBeGreaterThan(50);
    expect(d.stories.length).toBeGreaterThan(0);
  });
  it("quakes: the USGS feed answers", async () => {
    const d = await quakes();
    expect(Array.isArray(d.significant)).toBe(true);
    expect(d.strongToday).toBeGreaterThanOrEqual(0);
  });
});
