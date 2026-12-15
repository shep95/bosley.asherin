import { NoData } from "../../lib/server/http";
import { categoryOf, isGrim, type Category, type Market, type PredictionsData, type Venue } from "../predict";

/**
 * Prediction markets, read from each venue's own public data, no keys:
 * Polymarket's Gamma API, Kalshi's trade API (market data needs no account)
 * and Manifold's API. Every open market is read, paged, and put into one
 * shape; the relay then answers searches and filters from that one list.
 *
 * Odds are what people are betting, not what will happen. Two things are
 * left out on purpose: questions that bet on someone's death, and (unless a
 * reader asks for them) markets with too little behind them to mean much.
 */
const UA = "BosleyGlobalDesk/2.0 (+https://bosley.asherin.com)";
const get = async (url: string) => {
  const res = await fetch(url, { headers: { accept: "application/json", "user-agent": UA }, signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return (await res.json()) as unknown;
};
const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};
const arr = (v: unknown): unknown[] => {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") try { const p = JSON.parse(v) as unknown; return Array.isArray(p) ? p : []; } catch { return []; }
  return [];
};
const clamp01 = (v: number | null) => (v == null ? null : Math.min(1, Math.max(0, v)));

/* ---------- Polymarket ---------- */

interface PolyMarket {
  id?: string | number; question?: string; slug?: string; outcomes?: unknown; outcomePrices?: unknown;
  bestBid?: number | string; bestAsk?: number | string; lastTradePrice?: number | string; oneDayPriceChange?: number | string;
  volumeNum?: number | string; volume?: number | string; endDate?: string; closed?: boolean; active?: boolean;
  category?: string; events?: { slug?: string; title?: string; category?: string }[];
}
export function fromPoly(m: PolyMarket): Market | null {
  const outs = arr(m.outcomes).map(String);
  if (outs.length !== 2 || outs[0]!.toLowerCase() !== "yes") return null;
  const prices = arr(m.outcomePrices).map(num);
  const bid = clamp01(num(m.bestBid));
  const ask = clamp01(num(m.bestAsk));
  const yes = clamp01(bid != null && ask != null && ask > 0 ? (bid + ask) / 2 : prices[0] ?? num(m.lastTradePrice));
  if (yes == null || !m.question || m.id == null) return null;
  const slug = m.events?.[0]?.slug;
  const final = m.closed && prices[0] != null && (prices[0] >= 0.99 || prices[0] <= 0.01) ? (prices[0] >= 0.99 ? "yes" : "no") : null;
  return {
    id: `poly:${m.id}`,
    venue: "polymarket",
    q: m.question.trim(),
    cat: categoryOf(`${m.question} ${m.category ?? m.events?.[0]?.category ?? ""}`),
    yes,
    ask: ask ?? yes,
    bid: bid ?? yes,
    day: num(m.oneDayPriceChange),
    vol: num(m.volumeNum) ?? num(m.volume) ?? 0,
    play: false,
    traders: null,
    ends: m.endDate ?? null,
    url: slug ? `https://polymarket.com/event/${slug}` : `https://polymarket.com/market/${m.slug ?? ""}`,
    ...(m.closed ? { closed: true, result: final } : {}),
  };
}
/** Gamma answers at most 100 markets a page: read the busiest 2,500, five pages at a time. */
async function polymarket(): Promise<Market[]> {
  const PAGE = 100;
  const out: Market[] = [];
  for (let from = 0; from < 25; from += 5) {
    const got = await Promise.allSettled([0, 1, 2, 3, 4].map((k) => get(`https://gamma-api.polymarket.com/markets?active=true&closed=false&archived=false&limit=${PAGE}&offset=${(from + k) * PAGE}&order=volumeNum&ascending=false`).then((b) => arr(b) as PolyMarket[])));
    // the first page must answer; a later one that fails only ends the read early
    if (!from && got[0]!.status === "rejected") throw got[0].reason;
    const pages = got.map((g) => (g.status === "fulfilled" ? g.value : []));
    for (const rows of pages) for (const r of rows) { const m = fromPoly(r); if (m) out.push(m); }
    if (pages.some((rows) => rows.length < PAGE)) break;
  }
  // pages can overlap when a market's volume moves between two reads
  return [...new Map(out.map((m) => [m.id, m])).values()];
}

/* ---------- Kalshi ---------- */

interface KalshiMarket {
  ticker?: string; event_ticker?: string; title?: string; subtitle?: string; yes_sub_title?: string; status?: string; result?: string;
  yes_bid?: number; yes_ask?: number; last_price?: number; previous_price?: number;
  yes_bid_dollars?: string; yes_ask_dollars?: string; last_price_dollars?: string; previous_price_dollars?: string;
  volume?: number; volume_fp?: string; close_time?: string; mve_collection_ticker?: string; market_type?: string;
}
/** Kalshi files each event under a category of its own; these are the ones it uses, in the desk's sections. */
const KALSHI_CAT: Record<string, Category> = {
  Sports: "Sports", Politics: "Politics", Elections: "Politics", World: "World", Economics: "Economy", Financials: "Economy", Companies: "Economy",
  Crypto: "Crypto", "Science and Technology": "Tech & science", "Climate and Weather": "Tech & science", Health: "Tech & science", Entertainment: "Culture", Social: "Culture",
};
export interface KalshiEvent { event_ticker?: string; title?: string; sub_title?: string; category?: string; markets?: KalshiMarket[] }
const cents = (dollars: unknown, c: unknown) => num(dollars) ?? (num(c) != null ? num(c)! / 100 : null);
/** One Kalshi market, worded with its event's question when the event is known ("Who wins the match?" · "Draw"). */
export function fromKalshi(m: KalshiMarket, ev?: KalshiEvent): Market | null {
  if (!m.ticker || !m.title || m.mve_collection_ticker || m.ticker.startsWith("KXMVE") || (m.market_type && m.market_type !== "binary")) return null;
  const bid = clamp01(cents(m.yes_bid_dollars, m.yes_bid));
  const ask = clamp01(cents(m.yes_ask_dollars, m.yes_ask));
  const last = clamp01(cents(m.last_price_dollars, m.last_price));
  const prev = clamp01(cents(m.previous_price_dollars, m.previous_price));
  const yes = bid && ask ? (bid + ask) / 2 : last;
  if (yes == null) return null;
  const sub = m.yes_sub_title?.trim();
  const head = ev?.title?.trim();
  const many = (ev?.markets?.length ?? 0) > 1;
  const q = head
    ? many ? `${head} · ${sub || m.title.trim()}` : head
    : sub && !m.title.toLowerCase().includes(sub.toLowerCase()) ? `${m.title.trim()} · ${sub}` : m.title.trim();
  const series = (m.event_ticker ?? m.ticker).split("-")[0]!.toLowerCase();
  const settled = m.status === "settled" || m.status === "finalized" || m.status === "determined";
  return {
    id: `kalshi:${m.ticker}`,
    venue: "kalshi",
    q,
    cat: (ev?.category && KALSHI_CAT[ev.category]) || categoryOf(`${q} ${series}`),
    yes,
    ask: ask || yes,
    bid: bid || yes,
    day: prev != null && last != null && prev > 0 ? last - prev : null,
    // a contract pays at most a dollar, so contracts traded is an upper bound on dollars traded
    vol: num(m.volume_fp) ?? num(m.volume) ?? 0,
    play: false,
    traders: null,
    ends: m.close_time ?? null,
    url: `https://kalshi.com/markets/${series}`,
    ...(settled || m.status === "closed" ? { closed: true, result: m.result === "yes" || m.result === "no" ? m.result : m.result === "void" ? "void" : null } : {}),
  };
}
/** Open events with their markets (the events list leaves out multi-leg parlays), 200 a page. */
async function kalshi(): Promise<Market[]> {
  const out: Market[] = [];
  let cursor = "";
  for (let page = 0; page < 25; page++) {
    let body: { events?: KalshiEvent[]; cursor?: string };
    try {
      body = (await get(`https://api.elections.kalshi.com/trade-api/v2/events?status=open&with_nested_markets=true&limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`)) as typeof body;
    } catch (e) {
      if (!page) throw e;
      break; // a later page failing keeps what was read
    }
    for (const ev of body.events ?? []) for (const r of ev.markets ?? []) { if (r.status && r.status !== "active" && r.status !== "open") continue; const m = fromKalshi(r, ev); if (m) out.push(m); }
    cursor = body.cursor ?? "";
    if (!cursor || !body.events?.length) break;
  }
  return out;
}

/* ---------- Manifold (play money) ---------- */

interface ManiMarket {
  id?: string; question?: string; url?: string; probability?: number; volume?: number; volume24Hours?: number;
  uniqueBettorCount?: number; closeTime?: number; isResolved?: boolean; resolution?: string; outcomeType?: string;
}
export function fromManifold(m: ManiMarket): Market | null {
  if (!m.id || !m.question || m.outcomeType !== "BINARY" || typeof m.probability !== "number") return null;
  return {
    id: `mani:${m.id}`,
    venue: "manifold",
    q: m.question.trim(),
    cat: categoryOf(m.question),
    yes: clamp01(m.probability)!,
    ask: clamp01(m.probability)!,
    bid: clamp01(m.probability)!,
    day: null,
    vol: m.volume ?? 0,
    play: true,
    traders: m.uniqueBettorCount ?? null,
    ends: m.closeTime ? new Date(m.closeTime).toISOString() : null,
    url: m.url ?? `https://manifold.markets/market/${m.id}`,
    ...(m.isResolved ? { closed: true, result: m.resolution === "YES" ? "yes" : m.resolution === "NO" ? "no" : m.resolution === "CANCEL" ? "void" : null } : {}),
  };
}
async function manifold(): Promise<Market[]> {
  const rows = arr(await get("https://api.manifold.markets/v0/search-markets?term=&filter=open&contractType=BINARY&sort=liquidity&limit=1000")) as ManiMarket[];
  return rows.map(fromManifold).filter((m): m is Market => m !== null);
}

/* ---------- one list, kept for five minutes ---------- */

const VENUES: Record<Venue, () => Promise<Market[]>> = { polymarket, kalshi, manifold };
interface All { at: number; markets: Market[]; venues: { venue: Venue; ok: boolean; n: number }[] }
let all: All | null = null;
let loading: Promise<All> | null = null;

/** Small: under $1,000 traded on a real-money venue, or fewer than 25 people on Manifold. */
const open = (m: Market) => (m.yes >= 0.03 && m.yes <= 0.97 ? 1 : 0);
export const isSmall = (m: Market) => (m.play ? (m.traders ?? 0) < 25 : m.vol < 1000);

async function everything(): Promise<All> {
  if (all && Date.now() - all.at < 300_000) return all;
  loading ??= (async (): Promise<All> => {
    const got = await Promise.allSettled((Object.keys(VENUES) as Venue[]).map((v) => VENUES[v]()));
    const venues = (Object.keys(VENUES) as Venue[]).map((venue, k) => {
      const r = got[k]!;
      if (r.status === "rejected") console.warn(`predictions: ${venue} failed: ${String(r.reason).slice(0, 200)}`);
      // a venue that failed keeps its last good list rather than vanishing
      const kept = all?.markets.filter((m) => m.venue === venue) ?? [];
      return { venue, ok: r.status === "fulfilled", list: r.status === "fulfilled" ? r.value : kept };
    });
    const markets = venues.flatMap((v) => v.list).filter((m) => !isGrim(m.q));
    if (!markets.length) throw new Error("no prediction venue answered");
    const fresh: All = { at: Date.now(), markets, venues: venues.map((v) => ({ venue: v.venue, ok: v.ok, n: v.list.length })) };
    all = fresh;
    return fresh;
  })().finally(() => { loading = null; });
  return loading;
}

const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);

export interface Ask { q: string; cat: string; venue: string; small: boolean; sort: "vol" | "move" | "ends"; offset: number; limit: number; terms: string[] }

/** One page of markets for a search or a filter, plus what the page leaves out. */
export async function predictions(ask: Ask): Promise<PredictionsData> {
  const { markets, venues } = await everything();
  const need = words(ask.q);
  const terms = ask.terms.map((t) => words(t)).filter((t) => t.length);
  let list = markets.filter((m) => (!ask.venue || m.venue === ask.venue) && (!need.length || need.every((w) => m.q.toLowerCase().includes(w))));
  const cats: Record<string, number> = {};
  for (const m of list) if (ask.small || !isSmall(m)) cats[m.cat] = (cats[m.cat] ?? 0) + 1;
  if (ask.cat) list = list.filter((m) => m.cat === ask.cat);
  const hidden = ask.small ? 0 : list.filter(isSmall).length;
  if (!ask.small) list = list.filter((m) => !isSmall(m));
  // matched to stories: a market scores one point per story term its question names in full
  if (terms.length) {
    const scored = list.map((m) => { const w = new Set(words(m.q)); return { m, s: terms.filter((t) => t.every((x) => w.has(x))).length }; }).filter((x) => x.s > 0);
    list = scored.sort((a, b) => b.s - a.s || b.m.vol - a.m.vol).map((x) => x.m);
  } else if (ask.sort === "move") list = [...list].sort((a, b) => Math.abs(b.day ?? 0) - Math.abs(a.day ?? 0));
  else if (ask.sort === "ends") list = list.filter((m) => m.ends && Date.parse(m.ends) > Date.now()).sort((a, b) => Date.parse(a.ends!) - Date.parse(b.ends!));
  // most traded, but a question the money calls settled (under 3% or over 97%) goes below the open ones
  else list = [...list].sort((a, b) => (a.play === b.play ? (open(b) - open(a)) || b.vol - a.vol : a.play ? 1 : -1));
  return { markets: list.slice(ask.offset, ask.offset + ask.limit), total: list.length, hidden, cats, venues, all: markets.length };
}

/** Today's price, or the result, of the markets a reader holds (their own ids, nothing else). */
export async function marketsById(ids: string[]): Promise<{ markets: Market[] }> {
  const open = (await everything().catch(() => null))?.markets ?? [];
  const byId = new Map(open.map((m) => [m.id, m]));
  const out = await Promise.all(ids.map(async (id) => {
    const hit = byId.get(id);
    if (hit) return hit;
    const [venue, key] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)];
    try {
      if (venue === "poly") return fromPoly((await get(`https://gamma-api.polymarket.com/markets/${encodeURIComponent(key)}`)) as PolyMarket);
      if (venue === "kalshi") return fromKalshi(((await get(`https://api.elections.kalshi.com/trade-api/v2/markets/${encodeURIComponent(key)}`)) as { market?: KalshiMarket }).market ?? {});
      if (venue === "mani") return fromManifold((await get(`https://api.manifold.markets/v0/market/${encodeURIComponent(key)}`)) as ManiMarket);
    } catch {
      return null;
    }
    return null;
  }));
  const markets = out.filter((m): m is Market => m !== null);
  if (!markets.length) throw new NoData("none of these markets could be read");
  return { markets };
}
