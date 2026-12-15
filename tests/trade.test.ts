import { describe, expect, it } from "vitest";
import { betPrice, buy, cancel, fillPrice, fresh, queue, reserved, sell, settleBets, settleOrders, total, TradeError, type Quote } from "../src/desk/trade";
import { categoryOf, isGrim, type Market } from "../src/desk/predict";
import { fromKalshi, fromManifold, fromPoly } from "../src/desk/server/predict";
import { isSymbol, nextOpen, shapeQuote } from "../src/desk/server/quotes";

const T0 = Date.UTC(2026, 11, 14, 12);
const coin = { kind: "crypto" as const, key: "BTC-USD", name: "Bitcoin", currency: "USD", usdPerUnit: 1 };
const quote = (over: Partial<Quote> = {}): Quote => ({
  symbol: "7203.T", name: "Toyota", kind: "stock", exchange: "Tokyo", tz: "Asia/Tokyo", currency: "JPY", price: 3000, prev: 2950,
  usdPerUnit: 1 / 150, at: T0, open: false, opensAt: null, closesAt: null, bars: [], ...over,
});
const market = (over: Partial<Market> = {}): Market => ({
  id: "poly:1", venue: "polymarket", q: "Will it rain?", cat: "Other", yes: 0.4, ask: 0.42, bid: 0.38, day: null, vol: 5000,
  play: false, traders: null, ends: null, url: "https://polymarket.com", ...over,
});

describe("the play wallet", () => {
  it("starts with $50", () => {
    expect(fresh(T0).cash).toBe(50);
  });

  it("buys fractions, and averages what was paid across two buys", () => {
    let w = buy(fresh(T0), { ...coin, price: 100_000 }, 10, T0);
    w = buy(w, { ...coin, price: 50_000 }, 10, T0);
    const h = w.holdings[0]!;
    expect(w.cash).toBe(30);
    expect(h.qty).toBeCloseTo(0.0003, 10);
    expect(h.cost).toBe(20);
    expect(h.paid).toBeCloseTo(66_666.67, 1);
  });

  it("refuses to spend more than it has, or less than a cent", () => {
    expect(() => buy(fresh(T0), { ...coin, price: 1 }, 50.01, T0)).toThrow(TradeError);
    expect(() => buy(fresh(T0), { ...coin, price: 1 }, 0.001, T0)).toThrow(TradeError);
    expect(() => buy(fresh(T0), { ...coin, price: 1 }, 50, T0)).not.toThrow();
  });

  it("turns a foreign price into dollars at the rate given", () => {
    // ¥3,000 a share at ¥150 to the dollar is $20 a share: $10 buys half a share
    const w = buy(fresh(T0), { kind: "stock", key: "7203.T", name: "Toyota", currency: "JPY", price: 3000, usdPerUnit: 1 / 150 }, 10, T0);
    expect(w.holdings[0]!.qty).toBeCloseTo(0.5, 10);
  });

  it("sells part, keeps the rest at its share of the cost, and books the sale", () => {
    let w = buy(fresh(T0), { ...coin, price: 100 }, 20, T0); // 0.2 coins
    w = sell(w, w.holdings[0]!.id, 0.1, 150, 1, T0);
    expect(w.cash).toBe(45); // 30 left + 15 from the sale
    expect(w.holdings[0]!.qty).toBeCloseTo(0.1, 10);
    expect(w.holdings[0]!.cost).toBe(10);
    expect(w.done[0]).toMatchObject({ what: "sold", cost: 10, got: 15 });
  });

  it("removes a holding sold in full", () => {
    let w = buy(fresh(T0), { ...coin, price: 3 }, 10, T0);
    w = sell(w, w.holdings[0]!.id, w.holdings[0]!.qty, 3, 1, T0);
    expect(w.holdings).toHaveLength(0);
    expect(w.cash).toBe(50);
  });
});

describe("orders on a closed exchange", () => {
  it("hold their dollars aside, and give them back when cancelled", () => {
    let w = queue(fresh(T0), { action: "buy", kind: "stock", key: "7203.T", name: "Toyota", currency: "JPY", usd: 12 }, T0);
    expect(w.cash).toBe(38);
    expect(total(w, new Map(), new Map()).value).toBe(50);
    w = cancel(w, w.orders[0]!.id);
    expect(w.cash).toBe(50);
    expect(w.orders).toHaveLength(0);
  });

  it("fill at the first opening price after they were placed", () => {
    const o = { id: "o", action: "buy" as const, kind: "stock" as const, key: "7203.T", name: "Toyota", currency: "JPY", usd: 10, placed: T0 };
    expect(fillPrice(o, quote({ bars: [{ t: T0 - 86_400_000, o: 2900, c: 2950 }] }))).toBeNull();
    expect(fillPrice(o, quote({ bars: [{ t: T0 - 86_400_000, o: 2900, c: 2950 }, { t: T0 + 3_600_000, o: 3100, c: 3000 }] }))).toBe(3100);
    expect(fillPrice(o, quote({ open: true, at: T0 + 60_000, price: 3050 }))).toBe(3050);
  });

  it("settle into a holding once the exchange has opened", () => {
    let w = queue(fresh(T0), { action: "buy", kind: "stock", key: "7203.T", name: "Toyota", currency: "JPY", usd: 15 }, T0);
    w = settleOrders(w, [quote({ bars: [{ t: T0 + 3_600_000, o: 3000, c: 3010 }] })], T0 + 7_200_000);
    expect(w.orders).toHaveLength(0);
    expect(w.cash).toBe(35);
    expect(w.holdings[0]!.qty).toBeCloseTo(0.75, 10); // $15 at $20 a share
  });

  it("a waiting sell reserves its shares so they cannot be sold twice", () => {
    let w = buy(fresh(T0), { kind: "stock", key: "7203.T", name: "Toyota", currency: "JPY", price: 3000, usdPerUnit: 1 / 150 }, 20, T0); // 1 share
    w = queue(w, { action: "sell", kind: "stock", key: "7203.T", name: "Toyota", currency: "JPY", qty: 1 }, T0);
    expect(reserved(w, w.holdings[0]!)).toBeCloseTo(1, 10);
    expect(() => queue(w, { action: "sell", kind: "stock", key: "7203.T", name: "Toyota", currency: "JPY", qty: 0.5 }, T0)).toThrow(TradeError);
    w = settleOrders(w, [quote({ bars: [{ t: T0 + 1000, o: 4500, c: 4500 }] })], T0 + 2000);
    expect(w.holdings).toHaveLength(0);
    expect(w.cash).toBe(60); // $30 left plus one share at ¥4,500 = $30
  });
});

describe("prediction bets", () => {
  it("price each side off the one book", () => {
    const m = { ask: 0.42, bid: 0.38 };
    expect(betPrice(m, "yes", "buy")).toBe(0.42);
    expect(betPrice(m, "yes", "sell")).toBe(0.38);
    expect(betPrice(m, "no", "buy")).toBeCloseTo(0.62, 10);
    expect(betPrice(m, "no", "sell")).toBeCloseTo(0.58, 10);
  });

  it("pay a dollar a winning share, nothing a losing one, and the stake back when cancelled", () => {
    const at = (side: "yes" | "no", id: string) => ({ kind: "pred" as const, key: id, name: id, currency: "USD", price: 0.5, usdPerUnit: 1, side });
    let w = buy(fresh(T0), at("yes", "poly:1"), 10, T0); // 20 shares of Yes
    w = buy(w, at("no", "poly:2"), 10, T0);
    w = buy(w, at("yes", "mani:x"), 10, T0);
    w = settleBets(w, [market({ id: "poly:1", closed: true, result: "yes" }), market({ id: "poly:2", closed: true, result: "yes" }), market({ id: "mani:x", closed: true, result: "void" })], T0);
    expect(w.holdings).toHaveLength(0);
    expect(w.cash).toBe(20 + 20 + 0 + 10);
    expect(w.done.map((d) => d.what).sort()).toEqual(["lost", "void", "won"]);
  });

  it("wait while a market is closed but not yet resolved", () => {
    const w = buy(fresh(T0), { kind: "pred", key: "poly:1", name: "x", currency: "USD", price: 0.5, usdPerUnit: 1, side: "yes" }, 10, T0);
    expect(settleBets(w, [market({ closed: true, result: null })], T0).holdings).toHaveLength(1);
  });

  it("cannot be bought at a price of certain", () => {
    expect(() => buy(fresh(T0), { kind: "pred", key: "poly:1", name: "x", currency: "USD", price: 1, usdPerUnit: 1, side: "yes" }, 5, T0)).toThrow(TradeError);
  });
});

describe("the venues, read into one shape", () => {
  it("Polymarket: the middle of the book, with outcomes sent as JSON text", () => {
    const m = fromPoly({ id: 12, question: "Will the Fed cut rates in March?", outcomes: '["Yes","No"]', outcomePrices: '["0.3","0.7"]', bestBid: 0.29, bestAsk: 0.31, volumeNum: 120000, events: [{ slug: "fed-march" }] });
    expect(m).toMatchObject({ id: "poly:12", yes: 0.3, bid: 0.29, ask: 0.31, vol: 120000, cat: "Economy", url: "https://polymarket.com/event/fed-march" });
  });
  it("Polymarket: leaves out markets that are not Yes or No", () => {
    expect(fromPoly({ id: 1, question: "Who wins?", outcomes: '["Lakers","Celtics"]', outcomePrices: '["0.5","0.5"]' })).toBeNull();
  });
  it("Kalshi: prices in cents or dollars, and leaves out parlays", () => {
    const m = fromKalshi({ ticker: "KXBTC-26DEC-T100000", event_ticker: "KXBTC-26DEC", title: "Bitcoin above $100,000 on Dec 31?", yes_bid: 40, yes_ask: 44, last_price: 42, previous_price: 38, volume: 9000 });
    expect(m).toMatchObject({ id: "kalshi:KXBTC-26DEC-T100000", bid: 0.4, ask: 0.44, cat: "Crypto", url: "https://kalshi.com/markets/kxbtc" });
    expect(m!.yes).toBeCloseTo(0.42, 10);
    expect(m!.day).toBeCloseTo(0.04, 10);
    expect(fromKalshi({ ticker: "KXMVESPORTS-1", title: "Parlay", yes_bid: 10, yes_ask: 12 })).toBeNull();
    expect(fromKalshi({ ticker: "KXA-1", title: "x", yes_bid_dollars: "0.2500", yes_ask_dollars: "0.2700" })!.bid).toBe(0.25);
  });
  it("Kalshi: a market is worded with its event's question, and filed under the event's category", () => {
    const ev = { title: "New Zealand vs Australia, 2nd Test", category: "Sports", markets: [{}, {}, {}] };
    const m = fromKalshi({ ticker: "KXTESTMATCH-1-TIE", title: "Draw/Tie wins", yes_sub_title: "Draw/Tie", yes_bid: 21, yes_ask: 24 }, ev);
    expect(m).toMatchObject({ q: "New Zealand vs Australia, 2nd Test · Draw/Tie", cat: "Sports" });
    const one = fromKalshi({ ticker: "KXFED-1", title: "Fed cut?", yes_bid: 30, yes_ask: 32 }, { title: "Will the Fed cut in January?", category: "Economics", markets: [{}] });
    expect(one).toMatchObject({ q: "Will the Fed cut in January?", cat: "Economy" });
  });
  it("Kalshi: a voided market reads as void", () => {
    expect(fromKalshi({ ticker: "KXA-1", title: "x", last_price: 50, status: "settled", result: "void" })!.result).toBe("void");
  });
  it("Manifold: play money, with the number of people betting", () => {
    const m = fromManifold({ id: "abc", question: "Will SpaceX land on Mars by 2030?", outcomeType: "BINARY", probability: 0.12, volume: 5000, uniqueBettorCount: 300, isResolved: true, resolution: "CANCEL" });
    expect(m).toMatchObject({ id: "mani:abc", play: true, traders: 300, yes: 0.12, closed: true, result: "void" });
    expect(fromManifold({ id: "x", question: "Pick one", outcomeType: "MULTIPLE_CHOICE", probability: 0.5 })).toBeNull();
  });
  it("sorts questions into sections, and finds bets on a death", () => {
    expect(categoryOf("Who will win the 2028 US presidential election?")).toBe("Politics");
    expect(categoryOf("Will Ethereum hit $10k?")).toBe("Crypto");
    expect(isGrim("Will the pope die before 2027?")).toBe(true);
    expect(isGrim("Will the Dead Sea scrolls be digitised?")).toBe(true); // erring toward leaving out
    expect(isGrim("Will Arsenal win the league?")).toBe(false);
  });
});

describe("stock quotes", () => {
  it("take only plain ticker symbols", () => {
    for (const s of ["AAPL", "7203.T", "BTC-USD", "^N225", "JPY=X", "005930.KS"]) expect(isSymbol(s)).toBe(true);
    for (const s of ["", "../etc", "a b", "https://x", "A".repeat(21)]) expect(isSymbol(s)).toBe(false);
  });
  it("turn pence into pounds, and price the pound in dollars", () => {
    const now = Date.UTC(2026, 11, 14, 10);
    const q = shapeQuote({
      meta: { symbol: "SHEL.L", currency: "GBp", regularMarketPrice: 2700, chartPreviousClose: 2650, exchangeTimezoneName: "Europe/London", regularMarketTime: now / 1000, currentTradingPeriod: { regular: { start: now / 1000 - 3600, end: now / 1000 + 3600 } } },
      timestamp: [now / 1000 - 3600],
      indicators: { quote: [{ open: [2680], close: [2700] }] },
    }, 0.8, now);
    expect(q).toMatchObject({ currency: "GBP", price: 27, prev: 26.5, open: true, usdPerUnit: 1.25 });
    expect(q.bars[0]).toMatchObject({ o: 26.8, c: 27 });
  });
});

describe("when a closed exchange opens next", () => {
  it("is later today, the next weekday, or Monday after a weekend", () => {
    const tokyoOpen = Date.UTC(2026, 11, 15, 0, 0); // Tuesday 09:00 in Tokyo
    expect(nextOpen(tokyoOpen, "Asia/Tokyo", tokyoOpen - 3_600_000)).toBe(tokyoOpen);
    expect(nextOpen(tokyoOpen, "Asia/Tokyo", tokyoOpen + 8 * 3_600_000)).toBe(tokyoOpen + 86_400_000);
    const friday = Date.UTC(2026, 11, 18, 0, 0);
    expect(nextOpen(friday, "Asia/Tokyo", friday + 8 * 3_600_000)).toBe(friday + 3 * 86_400_000);
  });
});
