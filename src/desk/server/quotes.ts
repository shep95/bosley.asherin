import { NoData } from "../../lib/server/http";
import type { Quote, SymbolHit } from "../trade";

/**
 * Prices for paper trading, from Yahoo Finance's public feeds (the same keyless
 * chart feed the charts desk reads): any listed share on any exchange it
 * carries, and the coins it quotes against the dollar. Exchanges license
 * their own data; this is the nearest public record, often 15–20 minutes
 * behind, which is fine for play money and said so on every price.
 */
const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const get = async (url: string) => {
  const res = await fetch(url, { headers: { "user-agent": BROWSER, accept: "application/json" }, signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`quote feed ${res.status}`);
  return (await res.json()) as unknown;
};

/** A ticker as the feed spells them: letters, digits and . - ^ = only. */
export const isSymbol = (s: string) => /^\^?[A-Za-z0-9][A-Za-z0-9.=\-]{0,19}$/.test(s);

const TRADABLE = new Set(["EQUITY", "ETF", "CRYPTOCURRENCY", "MUTUALFUND"]);

export async function symbols(q: string): Promise<{ hits: SymbolHit[] }> {
  const body = (await get(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=15&newsCount=0&listsCount=0`)) as {
    quotes?: { symbol?: string; shortname?: string; longname?: string; exchange?: string; exchDisp?: string; quoteType?: string }[];
  };
  const hits = (body.quotes ?? [])
    .filter((x) => x.symbol && isSymbol(x.symbol) && TRADABLE.has(x.quoteType ?? ""))
    .map((x) => ({ symbol: x.symbol!, name: (x.longname || x.shortname || x.symbol)!.trim(), exchange: x.exchDisp ?? x.exchange ?? "", kind: x.quoteType === "CRYPTOCURRENCY" ? ("crypto" as const) : ("stock" as const) }));
  return { hits };
}

/** Some exchanges quote in a hundredth of their currency: pence, South African cents, agorot. */
const MINOR: Record<string, [string, number]> = { GBp: ["GBP", 100], GBX: ["GBP", 100], ZAc: ["ZAR", 100], ILA: ["ILS", 100] };

interface ChartMeta {
  symbol?: string; currency?: string; regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number; regularMarketTime?: number;
  exchangeName?: string; fullExchangeName?: string; exchangeTimezoneName?: string; instrumentType?: string; longName?: string; shortName?: string;
  currentTradingPeriod?: { regular?: { start?: number; end?: number } };
}

async function chart(sym: string) {
  const body = (await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5d&interval=1d`)) as {
    chart?: { result?: { meta?: ChartMeta; timestamp?: number[]; indicators?: { quote?: { open?: (number | null)[]; close?: (number | null)[] }[] } }[] };
  };
  const r = body.chart?.result?.[0];
  if (!r?.meta?.regularMarketPrice) throw new Error("quote shape");
  return r;
}

const fxMemo = new Map<string, { at: number; perUsd: number }>();
/** Units of a currency per dollar, from the same feed (USDJPY and the like), kept for ten minutes. */
async function perUsd(cur: string): Promise<number> {
  if (cur === "USD") return 1;
  const hit = fxMemo.get(cur);
  if (hit && Date.now() - hit.at < 600_000) return hit.perUsd;
  const r = await chart(`${cur}=X`);
  const v = r.meta!.regularMarketPrice!;
  fxMemo.set(cur, { at: Date.now(), perUsd: v });
  return v;
}

/**
 * The next opening after `now`, from the session start Yahoo gives (today's, even once it has passed):
 * the same time on the next weekday in the exchange's own zone. Holidays are not known here, so this
 * is when it should open; an order still fills only at a real opening price.
 */
export function nextOpen(start: number, tz: string, now: number): number {
  let t = start;
  const day = (x: number) => { try { return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(x); } catch { return new Date(x).toUTCString().slice(0, 3); } };
  for (let k = 0; k < 8 && (t <= now || day(t) === "Sat" || day(t) === "Sun"); k++) t += 86_400_000;
  return t;
}

export function shapeQuote(r: Awaited<ReturnType<typeof chart>>, fx: number, now = Date.now()): Quote {
  const m = r.meta!;
  const [cur, div] = MINOR[m.currency ?? ""] ?? [m.currency ?? "USD", 1];
  const crypto = m.instrumentType === "CRYPTOCURRENCY";
  const reg = m.currentTradingPeriod?.regular;
  const open = crypto || (reg?.start != null && reg?.end != null && now >= reg.start * 1000 && now < reg.end * 1000);
  const price = m.regularMarketPrice! / div;
  const prev = (m.chartPreviousClose ?? m.previousClose ?? null) != null ? (m.chartPreviousClose ?? m.previousClose)! / div : null;
  const q = r.indicators?.quote?.[0];
  const bars = (r.timestamp ?? []).map((t, k) => ({ t: t * 1000, o: q?.open?.[k] != null ? q.open[k]! / div : null, c: q?.close?.[k] != null ? q.close[k]! / div : null }));
  return {
    symbol: m.symbol ?? "",
    name: (m.longName || m.shortName || m.symbol || "").trim(),
    kind: crypto ? "crypto" : "stock",
    exchange: m.fullExchangeName ?? m.exchangeName ?? "",
    tz: m.exchangeTimezoneName ?? "UTC",
    currency: cur,
    price,
    prev,
    usdPerUnit: 1 / fx,
    at: m.regularMarketTime ? m.regularMarketTime * 1000 : now,
    open,
    opensAt: open || !reg?.start ? null : nextOpen(reg.start * 1000, m.exchangeTimezoneName ?? "UTC", now),
    closesAt: open && !crypto && reg?.end ? reg.end * 1000 : null,
    bars,
  };
}

export async function quotes(list: string[]): Promise<{ quotes: Quote[] }> {
  const got = await Promise.all(list.map(async (sym) => {
    try {
      const r = await chart(sym);
      const raw = r.meta!.currency ?? "USD";
      const cur = MINOR[raw]?.[0] ?? raw;
      return shapeQuote(r, await perUsd(cur));
    } catch {
      return null;
    }
  }));
  const out = got.filter((q): q is Quote => q !== null);
  if (!out.length) throw new NoData("no price for these symbols");
  return { quotes: out };
}
