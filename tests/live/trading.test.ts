import { describe, expect, it } from "vitest";
import { predictions } from "../../src/desk/server/predict";
import { quotes, symbols } from "../../src/desk/server/quotes";

/**
 * The odds and the paper-trading prices against the real venues, nightly.
 * A venue that answers with nothing readable (its shape changed, or every
 * market it sent was filtered out) fails here before a reader sees a thin list.
 */
const ask = { q: "", cat: "", venue: "", small: true, sort: "vol" as const, offset: 0, limit: 50, terms: [] };

describe("live odds and prices", () => {
  it("every prediction venue gives hundreds of readable markets", async () => {
    const d = await predictions(ask);
    for (const v of d.venues) {
      expect(v.ok, `${v.venue} answered`).toBe(true);
      expect(v.n, `${v.venue} markets read`).toBeGreaterThan(200);
    }
    expect(d.markets.every((m) => m.yes >= 0 && m.yes <= 1 && m.ask >= m.bid)).toBe(true);
  });
  it("shares on three continents and a coin, each priced in its own currency and in dollars", async () => {
    const { quotes: q } = await quotes(["AAPL", "7203.T", "SHEL.L", "BTC-USD"]);
    const by = new Map(q.map((x) => [x.symbol, x]));
    expect(by.get("AAPL")?.currency).toBe("USD");
    expect(by.get("7203.T")?.currency).toBe("JPY");
    expect(by.get("SHEL.L")?.currency).toBe("GBP"); // quoted in pence upstream
    expect(by.get("SHEL.L")!.price).toBeLessThan(200); // pounds, not pence
    for (const x of q) expect(x.price * x.usdPerUnit).toBeGreaterThan(0);
    expect(by.get("BTC-USD")?.open).toBe(true);
  });
  it("search finds a company on its home exchange", async () => {
    const { hits } = await symbols("toyota");
    expect(hits.some((h) => h.symbol === "7203.T")).toBe(true);
  });
});
