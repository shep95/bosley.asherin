import { useSyncExternalStore } from "react";
import type { Market, Venue } from "./predict";

/**
 * Paper trading: $50 of play money, kept in this browser only (no account,
 * nothing sent anywhere). Shares, coins and prediction bets all draw on the
 * one wallet. Everything that changes the wallet is a plain function of the
 * wallet and a price, so it can be checked on its own (tests/trade.test.ts).
 */
export const START = 50;

/* ---------- prices, as the relay gives them ---------- */

export interface SymbolHit { symbol: string; name: string; exchange: string; kind: "stock" | "crypto" }
export interface Quote {
  symbol: string;
  name: string;
  kind: "stock" | "crypto";
  exchange: string;
  tz: string;
  /** the currency the price is in (minor units such as pence already turned into pounds) */
  currency: string;
  price: number;
  prev: number | null;
  /** dollars per one unit of `currency`, at the feed's rate */
  usdPerUnit: number;
  /** when the price was set, ms */
  at: number;
  open: boolean;
  opensAt: number | null;
  closesAt: number | null;
  /** the last few daily sessions: start time, opening and closing price */
  bars: { t: number; o: number | null; c: number | null }[];
}

/* ---------- the wallet ---------- */

export type Kind = "stock" | "crypto" | "pred";
export interface Holding {
  id: string;
  kind: Kind;
  /** a ticker for shares and coins, a market id for a bet */
  key: string;
  side?: "yes" | "no";
  name: string;
  venue?: Venue;
  url?: string;
  exchange?: string;
  qty: number;
  /** dollars paid for what is still held */
  cost: number;
  /** average price paid, in the holding's own currency (0–1 for a bet) */
  paid: number;
  currency: string;
  at: number;
}
/** An order waiting for a closed exchange to open. A buy holds its dollars aside; a sell holds its shares. */
export interface Order {
  id: string;
  action: "buy" | "sell";
  kind: Kind;
  key: string;
  name: string;
  exchange?: string;
  currency: string;
  usd?: number;
  qty?: number;
  placed: number;
}
export interface Done {
  id: string;
  kind: Kind;
  name: string;
  side?: "yes" | "no";
  what: "sold" | "won" | "lost" | "void";
  cost: number;
  got: number;
  at: number;
}
export interface Wallet {
  v: 1;
  began: number;
  cash: number;
  holdings: Holding[];
  orders: Order[];
  done: Done[];
}

export const fresh = (now = Date.now()): Wallet => ({ v: 1, began: now, cash: START, holdings: [], orders: [], done: [] });
const r2 = (v: number) => Math.round(v * 100) / 100;
const uid = (now: number) => `${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const holdingId = (kind: Kind, key: string, side?: "yes" | "no") => `${kind}:${key}${side ? `:${side}` : ""}`;

export class TradeError extends Error {}

/** What one share, coin or bet costs to buy now, and fetches when sold, in its own currency. */
export function betPrice(m: Pick<Market, "ask" | "bid">, side: "yes" | "no", action: "buy" | "sell") {
  // a No share is the other side of the same book: buying No costs what selling Yes would leave
  if (side === "yes") return action === "buy" ? m.ask : m.bid;
  return action === "buy" ? 1 - m.bid : 1 - m.ask;
}

export interface Fill { kind: Kind; key: string; name: string; currency: string; price: number; usdPerUnit: number; side?: "yes" | "no"; venue?: Venue; url?: string; exchange?: string }

/** Spend `usd` of the wallet's cash at `price`. Fractions of a share are fine. */
export function buy(w: Wallet, f: Fill, usd: number, now = Date.now(), fromOrder = false): Wallet {
  const spend = r2(usd);
  if (!(spend >= 0.01)) throw new TradeError("The least you can spend is 1¢.");
  if (!fromOrder && spend > r2(w.cash) + 1e-9) throw new TradeError(`You have $${w.cash.toFixed(2)} of play money to spend.`);
  if (!(f.price > 0) || !(f.usdPerUnit > 0)) throw new TradeError("There is no price to buy at right now.");
  if (f.kind === "pred" && f.price >= 1) throw new TradeError("This side is already priced at certain: nothing to win.");
  const qty = spend / (f.price * f.usdPerUnit);
  const id = holdingId(f.kind, f.key, f.side);
  const had = w.holdings.find((h) => h.id === id);
  const next: Holding = had
    ? { ...had, qty: had.qty + qty, cost: r2(had.cost + spend), paid: (had.paid * had.qty + f.price * qty) / (had.qty + qty), at: now }
    : { id, kind: f.kind, key: f.key, side: f.side, name: f.name, venue: f.venue, url: f.url, exchange: f.exchange, qty, cost: spend, paid: f.price, currency: f.currency, at: now };
  return { ...w, cash: fromOrder ? w.cash : r2(w.cash - spend), holdings: [...w.holdings.filter((h) => h.id !== id), next] };
}

/** Sell `qty` of a holding at `price` (its own currency). */
export function sell(w: Wallet, id: string, qty: number, price: number, usdPerUnit: number, now = Date.now()): Wallet {
  const h = w.holdings.find((x) => x.id === id);
  if (!h) throw new TradeError("You don't hold this.");
  const held = h.qty - reserved(w, h);
  const q = Math.min(qty, held);
  if (!(q > 0)) throw new TradeError("Nothing left to sell: it is already set to sell at the next open.");
  if (!(price >= 0) || !(usdPerUnit > 0)) throw new TradeError("There is no price to sell at right now.");
  const got = r2(q * price * usdPerUnit);
  const share = q / h.qty;
  const costOut = r2(h.cost * share);
  const left = h.qty - q;
  const holdings = left / h.qty < 1e-9 ? w.holdings.filter((x) => x.id !== id) : w.holdings.map((x) => (x.id === id ? { ...x, qty: left, cost: r2(x.cost - costOut) } : x));
  return { ...w, cash: r2(w.cash + got), holdings, done: [{ id: uid(now), kind: h.kind, name: h.name, side: h.side, what: "sold" as const, cost: costOut, got, at: now }, ...w.done].slice(0, 200) };
}

/** Shares already promised to a waiting sell order. */
export const reserved = (w: Wallet, h: Holding) => w.orders.filter((o) => o.action === "sell" && o.key === h.key && o.kind === h.kind).reduce((s, o) => s + (o.qty ?? 0), 0);

/** An exchange is closed: the order waits, and fills at the price it opens at. */
export function queue(w: Wallet, o: Omit<Order, "id" | "placed">, now = Date.now()): Wallet {
  if (o.action === "buy") {
    const usd = r2(o.usd ?? 0);
    if (!(usd >= 0.01)) throw new TradeError("The least you can spend is 1¢.");
    if (usd > r2(w.cash) + 1e-9) throw new TradeError(`You have $${w.cash.toFixed(2)} of play money to spend.`);
    return { ...w, cash: r2(w.cash - usd), orders: [...w.orders, { ...o, usd, id: uid(now), placed: now }] };
  }
  const h = w.holdings.find((x) => x.key === o.key && x.kind === o.kind);
  if (!h || !(o.qty! > 0) || o.qty! > h.qty - reserved(w, h) + 1e-12) throw new TradeError("You don't hold that many to sell.");
  return { ...w, orders: [...w.orders, { ...o, id: uid(now), placed: now }] };
}

export function cancel(w: Wallet, id: string): Wallet {
  const o = w.orders.find((x) => x.id === id);
  if (!o) return w;
  return { ...w, cash: o.action === "buy" ? r2(w.cash + (o.usd ?? 0)) : w.cash, orders: w.orders.filter((x) => x.id !== id) };
}

/** The price a waiting order fills at: the first opening after it was placed, else the live price once trading has passed it. */
export function fillPrice(o: Order, q: Quote): number | null {
  const bar = q.bars.find((b) => b.t > o.placed && b.o != null && b.o > 0);
  if (bar) return bar.o;
  if (q.open && q.at > o.placed) return q.price;
  return null;
}

/** Fill every waiting order whose exchange has opened since. */
export function settleOrders(w: Wallet, quotes: Quote[], now = Date.now()): Wallet {
  let next = w;
  for (const o of w.orders) {
    const q = quotes.find((x) => x.symbol === o.key);
    const price = q && fillPrice(o, q);
    if (!q || price == null) continue;
    next = { ...next, orders: next.orders.filter((x) => x.id !== o.id) };
    try {
      if (o.action === "buy") next = buy(next, { kind: o.kind, key: o.key, name: o.name, currency: q.currency, price, usdPerUnit: q.usdPerUnit, exchange: o.exchange }, o.usd ?? 0, now, true);
      else {
        const h = next.holdings.find((x) => x.key === o.key && x.kind === o.kind);
        if (h) next = sell(next, h.id, o.qty ?? 0, price, q.usdPerUnit, now);
      }
    } catch {
      // an order that cannot fill (a holding sold meanwhile) gives back what it held
      if (o.action === "buy") next = { ...next, cash: r2(next.cash + (o.usd ?? 0)) };
    }
  }
  return next;
}

/** A market resolved: each winning share pays $1, a losing one nothing; a cancelled one gives the stake back. */
export function settleBets(w: Wallet, markets: Market[], now = Date.now()): Wallet {
  let next = w;
  for (const h of w.holdings.filter((x) => x.kind === "pred")) {
    const m = markets.find((x) => x.id === h.key);
    if (!m?.closed || !m.result) continue;
    const won = m.result === h.side;
    const what = m.result === "void" ? ("void" as const) : won ? ("won" as const) : ("lost" as const);
    const got = what === "void" ? h.cost : won ? r2(h.qty) : 0;
    next = {
      ...next,
      cash: r2(next.cash + got),
      holdings: next.holdings.filter((x) => x.id !== h.id),
      done: [{ id: uid(now), kind: "pred" as const, name: h.name, side: h.side, what, cost: h.cost, got, at: now }, ...next.done].slice(0, 200),
    };
  }
  return next;
}

/** A holding's worth in dollars now: what it would fetch if sold (a bet at its bid), else what it cost. */
export function worth(h: Holding, quotes: Map<string, Quote>, markets: Map<string, Market>): number | null {
  if (h.kind === "pred") {
    const m = markets.get(h.key);
    return m ? h.qty * betPrice(m, h.side ?? "yes", "sell") : null;
  }
  const q = quotes.get(h.key);
  return q ? h.qty * q.price * q.usdPerUnit : null;
}

export function total(w: Wallet, quotes: Map<string, Quote>, markets: Map<string, Market>) {
  const held = w.holdings.reduce((s, h) => s + (worth(h, quotes, markets) ?? h.cost), 0);
  const waiting = w.orders.reduce((s, o) => s + (o.action === "buy" ? o.usd ?? 0 : 0), 0);
  return { value: w.cash + held + waiting, cash: w.cash, held, waiting };
}

/* ---------- kept in this browser ---------- */

const KEY = "bosley:wallet";
const listeners = new Set<() => void>();
let cache: Wallet | null = null;

function valid(x: unknown): x is Wallet {
  const w = x as Wallet;
  return !!w && w.v === 1 && typeof w.cash === "number" && Number.isFinite(w.cash) && Array.isArray(w.holdings) && Array.isArray(w.orders) && Array.isArray(w.done);
}
export function readWallet(): Wallet {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as unknown;
    cache = valid(raw) ? raw : fresh();
  } catch {
    cache = fresh();
  }
  return cache;
}
export function writeWallet(next: Wallet) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: the wallet lasts for this visit */
  }
  listeners.forEach((l) => l());
}
export const resetWallet = () => writeWallet(fresh());

const subscribe = (l: () => void) => {
  listeners.add(l);
  // another tab traded: read it again
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cache = null; l(); } };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(l); window.removeEventListener("storage", onStorage); };
};
const SERVER = fresh(0);
export const useWallet = () => useSyncExternalStore(subscribe, readWallet, () => SERVER);
/** Change the wallet with one of the functions above; the error, if any, is the reader's to see. */
export function act(f: (w: Wallet) => Wallet): string | null {
  try {
    writeWallet(f(readWallet()));
    return null;
  } catch (e) {
    return e instanceof TradeError ? e.message : "That trade could not be made.";
  }
}

export const money = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
export const signedMoney = (v: number) => `${v > 0.004 ? "+" : v < -0.004 ? "−" : ""}$${Math.abs(v).toFixed(2)}`;
export function local(v: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: v >= 1000 ? 2 : v >= 1 ? 2 : 4 }).format(v);
  } catch {
    return `${v.toFixed(2)} ${currency}`;
  }
}
/** Shares to four places, coins to as many as they need. */
export const qtyText = (q: number) => (q >= 100 ? q.toFixed(2) : q >= 1 ? q.toFixed(4) : q.toPrecision(4));
