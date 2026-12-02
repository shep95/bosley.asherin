import { countryByIso } from "../catalog";
import { GLOBAL, INDEXES, type Instrument } from "../markets";
import { findMoves, type Bar, type Move } from "../moves";
import { OUTLETS } from "../outlets";
import { pressOf, wire, type NewsItem } from "./feed-sources";

/**
 * Charts for the desk, each read from the nearest keyless public source
 * (see ../markets.ts), with the days that moved unusually marked and, where
 * the nation's own outlets still carry that day's stories, what its press
 * was reporting. A headline next to a move is context, not a proven cause.
 */
const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

interface Series {
  bars: Bar[];
  last: number | null;
  lastAt: string | null;
  currency: string | null;
  timezone: string | null;
  /** today's regular session, when the source says */
  session: { open: string; close: string } | null;
  source: string;
  delayed: boolean;
}

async function yahoo(sym: string): Promise<Series> {
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1y&interval=1d`, {
    headers: { "user-agent": BROWSER, accept: "application/json" },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`chart feed ${res.status}`);
  const r = ((await res.json()) as { chart?: { result?: YahooResult[] } }).chart?.result?.[0];
  const q = r?.indicators?.quote?.[0];
  if (!r?.timestamp || !q?.close) throw new Error("chart feed shape");
  const off = r.meta?.gmtoffset ?? 0;
  const bars: Bar[] = [];
  r.timestamp.forEach((ts, k) => {
    const c = q.close![k];
    if (c == null || !Number.isFinite(c)) return;
    const o = q.open?.[k];
    bars.push({ t: new Date((ts + off) * 1000).toISOString().slice(0, 10), o: o != null && Number.isFinite(o) ? o : null, c });
  });
  if (bars.length < 20) throw new Error("too little history");
  const reg = r.meta?.currentTradingPeriod?.regular;
  return {
    bars,
    last: r.meta?.regularMarketPrice ?? bars.at(-1)!.c,
    lastAt: r.meta?.regularMarketTime ? new Date(r.meta.regularMarketTime * 1000).toISOString() : null,
    currency: r.meta?.currency ?? null,
    timezone: r.meta?.exchangeTimezoneName ?? null,
    session: reg?.start && reg?.end ? { open: new Date(reg.start * 1000).toISOString(), close: new Date(reg.end * 1000).toISOString() } : null,
    source: "Yahoo Finance public chart feed",
    delayed: true,
  };
}

interface YahooResult {
  timestamp?: number[];
  meta?: {
    gmtoffset?: number;
    currency?: string;
    regularMarketPrice?: number;
    regularMarketTime?: number;
    exchangeTimezoneName?: string;
    currentTradingPeriod?: { regular?: { start?: number; end?: number } };
  };
  indicators?: { quote?: { open?: (number | null)[]; close?: (number | null)[] }[] };
}

/* ---- currencies: which currency a country uses, and the BIS's own series ---- */

const SDMX_CSV = "application/vnd.sdmx.data+csv;version=1.0.0";
const EURO = new Set("AT BE HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES AD MC SM VA ME XK".split(" "));
let currencyMap: { at: number; map: Map<string, string> } | null = null;

async function bisCsv(path: string): Promise<Record<string, string>[]> {
  const res = await fetch(`https://stats.bis.org/api/v1/data/BIS,WS_XRU,1.0/${path}`, { headers: { accept: SDMX_CSV, "user-agent": BROWSER }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`bis ${res.status}`);
  const lines = (await res.text()).trim().split(/\r?\n/);
  const head = lines[0]!.split(",");
  return lines.slice(1).map((l) => Object.fromEntries(l.split(",").map((c, k) => [head[k]!, c])));
}

/** Country → currency code, from the BIS's own table of daily dollar rates. */
async function currencies(): Promise<Map<string, string>> {
  if (currencyMap && Date.now() - currencyMap.at < 86_400_000) return currencyMap.map;
  const rows = await bisCsv("D..?lastNObservations=1&detail=dataonly");
  const map = new Map(rows.map((r) => [r.REF_AREA!, r.CURRENCY!]));
  currencyMap = { at: Date.now(), map };
  return map;
}

async function bisFx(area: string, cur: string): Promise<Series> {
  const rows = await bisCsv(`D.${area}.${cur}.A?lastNObservations=260&detail=dataonly`);
  const bars: Bar[] = rows.map((r) => ({ t: r.TIME_PERIOD!, o: null, c: Number(r.OBS_VALUE) })).filter((b) => Number.isFinite(b.c) && b.c > 0);
  if (bars.length < 20) throw new Error("too little history");
  return { bars, last: bars.at(-1)!.c, lastAt: `${bars.at(-1)!.t}T00:00:00.000Z`, currency: cur, timezone: null, session: null, source: "Bank for International Settlements, daily US dollar exchange rates", delayed: false };
}

async function fxSeries(iso: string): Promise<Series & { code: string }> {
  const area = EURO.has(iso) ? "XM" : iso;
  if (iso === "US") throw new Error("the dollar is the yardstick: see the US dollar index");
  const code = area === "XM" ? "EUR" : (await currencies()).get(area);
  if (!code) throw new Error("no public daily rate for this currency");
  try {
    return { ...(await yahoo(`${code}=X`)), code };
  } catch {
    return { ...(await bisFx(area, code)), code };
  }
}

/* ---- what the press was reporting on a marked day ---- */

const MARKET_WORDS = /\b(stocks?|shares?|market|markets|index|bourse|investors?|rally|rallies|slump|plunge|plunges|surge|surges|sell-?off|currency|exchange rate|central bank|interest rates?|rate (cut|hike|rise)|inflation|tariffs?|sanctions?|bonds?|yields?|oil|gold|gdp|economy|economic|recession|budget|debt|default|bank|banks|trade|exports?|election|vote|coup|war|strike|ceasefire|earthquake)\b/i;

function storiesFor(items: NewsItem[], day: string, name: string): NewsItem[] {
  const lo = Date.parse(`${day}T00:00:00Z`) - 18 * 3_600_000; // the evening before counts: it is what the market woke up to
  const hi = Date.parse(`${day}T00:00:00Z`) + 30 * 3_600_000;
  const words = new RegExp(name.split(/[\s/&]+/).filter((w) => w.length > 3).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") || "$^", "i");
  const seen = new Set<string>();
  return items
    .filter((i) => i.published && Date.parse(i.published) >= lo && Date.parse(i.published) < hi)
    .filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)))
    .map((i) => {
      const text = `${i.title} ${i.summary ?? ""}`;
      return { i, score: (words.test(text) ? 3 : 0) + (MARKET_WORDS.test(i.title) ? 2 : 0) + (MARKET_WORDS.test(i.summary ?? "") ? 1 : 0) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.i.published ?? "").localeCompare(a.i.published ?? ""))
    .slice(0, 4)
    .map(({ i: { summary: _s, ...rest } }) => rest);
}

export interface MarkedMove extends Move {
  stories: NewsItem[];
  /** why there are no stories, when there are none */
  note: string | null;
}

async function explain(moves: Move[], name: string, load: () => Promise<NewsItem[]>, whose: string): Promise<MarkedMove[]> {
  const recent = moves.filter((m) => Date.now() - Date.parse(m.t) < 6 * 86_400_000);
  const items = recent.length ? await load().catch(() => [] as NewsItem[]) : [];
  return moves.map((m) => {
    if (!recent.includes(m)) return { ...m, stories: [], note: `${whose} feeds no longer carry that day's stories.` };
    const stories = storiesFor(items, m.t, name);
    return { ...m, stories, note: stories.length ? null : `Nothing in ${whose} feeds that day reads as market news.` };
  });
}

/* ---- the answers the desk asks for ---- */

function shape(inst: { name: string; venue: string; sym?: string }, s: Series, moves: MarkedMove[], extra: Record<string, unknown> = {}) {
  const bars = s.bars;
  const prev = bars.length > 1 ? bars.at(-2)!.c : null;
  const last = s.last ?? bars.at(-1)!.c;
  return {
    name: inst.name,
    venue: inst.venue,
    symbol: inst.sym ?? null,
    currency: s.currency,
    last,
    lastAt: s.lastAt,
    // against the previous trading day's close
    change: prev ? last / (Math.abs(bars.at(-1)!.c - last) < 1e-9 ? prev : bars.at(-1)!.c) - 1 : null,
    yearChange: last / bars[0]!.c - 1,
    session: s.session,
    timezone: s.timezone,
    source: s.source,
    delayed: s.delayed,
    bars: bars.map((b) => [b.t, b.c] as [string, number]),
    moves,
    rule: "A day is marked when its move is at least twice the typical daily move of the thirty trading days before it.",
    ...extra,
  };
}

export async function countryChart(iso: string, kind: "index" | "fx") {
  const country = countryByIso.get(iso)?.name ?? iso;
  const whose = OUTLETS[iso]?.length ? `${country}'s own outlets'` : "the world wires'";
  const load = () => (OUTLETS[iso]?.length ? pressOf(iso) : wire("business").then((w) => w.items));
  if (kind === "index") {
    const inst = INDEXES[iso];
    if (!inst) throw new Error("no public stock index for this country");
    const s = await yahoo(inst.sym);
    return shape(inst, s, await explain(findMoves(s.bars), `${inst.name} ${country} stocks`, load, whose));
  }
  const s = await fxSeries(iso);
  const inst = { name: `${s.code} per US dollar`, venue: "foreign exchange" };
  return shape(inst, s, await explain(findMoves(s.bars), `${s.code} currency ${country}`, load, whose), { code: s.code, note: "A rising line means the currency is weakening against the dollar." });
}

export async function globalChart(id: string) {
  const inst = GLOBAL[id];
  if (!inst) throw new Error("unknown benchmark");
  const s = await yahoo(inst.sym);
  return shape(inst, s, await explain(findMoves(s.bars), inst.name, () => wire("business").then((w) => w.items), "the business wires'"), { unit: inst.unit });
}

/** Upkeep: which catalogued symbols answer, so dead ones can be pruned. */
export async function chartcheck() {
  const all: [string, Instrument][] = [...Object.entries(INDEXES), ...Object.entries(GLOBAL)];
  const failing: { id: string; sym: string; error: string }[] = [];
  let ok = 0;
  let next = 0;
  const worker = async () => {
    while (next < all.length) {
      const [id, inst] = all[next++]!;
      try {
        const s = await yahoo(inst.sym);
        const age = (Date.now() - Date.parse(`${s.bars.at(-1)!.t}T00:00:00Z`)) / 86_400_000;
        if (age > 10) throw new Error(`stale: last bar ${s.bars.at(-1)!.t}`);
        ok++;
      } catch (e) {
        failing.push({ id, sym: inst.sym, error: String((e as Error)?.message ?? e).slice(0, 60) });
      }
    }
  };
  await Promise.all(Array.from({ length: 10 }, worker));
  // one-off: alternates for symbols that did not answer
  const TRY = "^SPIPSA ^SPCLXIPSA SPBLPGPT.LM M.BA ^WIG WIG.WA ^BUX BET.RO PX.PR FPXAA.PR RTSI.ME DFMGI.AE FADGI.FGI ^TASI DSM.QA ^GNRI.QA ^BKA.KW ^EGX30.CA EGX30.CA ^NASI MASI.CS ^MASI.CS ^CSEALL ^KSE100 KSE100.KA ^PSI ^PSEi ^VNI ^SET ^SETI ^OMXI15 ^OMXIGI ICOLCAP.CL ^XU100 ^TA125 ^JN0U.JO ^NGSE30 ^DSE30 ^CASE ^TUNINDEX ^BLSI ^AMGNRLX ^BSEX ^MSM30 ^KZKAK ^UX ^BELEX15 ^CRBEX ^SBITOP ^SOFIX ^MSE ^NSEI ^HNX30 ^STOXX ^SP500-10 ^AORD ^KLCI ^JKLQ45".split(" ");
  const alternates: string[] = [];
  await Promise.all(TRY.map(async (sym) => { try { const s = await yahoo(sym); if ((Date.now() - Date.parse(`${s.bars.at(-1)!.t}T00:00:00Z`)) / 86_400_000 < 10) alternates.push(`${sym}:${s.bars.length}`); } catch { /* not there */ } }));
  const cur = await currencies().then((m) => m.size).catch((e) => `error: ${String(e).slice(0, 60)}`);
  return { ok, total: all.length, failing, currencies: cur, alternates };
}
