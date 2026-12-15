import { countryByIso } from "../catalog";
import { CURRENCY } from "../currencies";
import { GLOBAL, INDEXES, type Instrument } from "../markets";
import { findMoves, type Bar, type Move } from "../moves";
import { OUTLETS } from "../outlets";
import { pressOf, pulseCounts, wire, type NewsItem } from "./feed-sources";
import { NoData } from "../../lib/server/http";
import { dayKey, hourKey, recall, remember, surprise } from "../../lib/server/history";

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
  const code = CURRENCY[iso];
  if (!code) throw new NoData("no currency on record for this country");
  if (code === "USD") throw new NoData(iso === "US" ? "the dollar is the yardstick: see the US dollar index" : "this country uses the US dollar");
  try {
    const s = await yahoo(`${code}=X`);
    // currencies trade round the clock: there is no open to gap at, and no session
    return { ...s, bars: s.bars.map((b) => ({ ...b, o: null })), session: null, code };
  } catch {
    // the official record, where the public feed has none: the BIS's own daily series
    const area = code === "EUR" ? "XM" : [...(await currencies())].find(([, c]) => c === code)?.[0];
    if (!area) throw new Error(`no public daily rate is published for ${code}`);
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
    if (!recent.includes(m)) return { ...m, stories: [], note: null };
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
    change: prev ? last / (Math.abs(bars.at(-1)!.c / last - 1) < 1e-6 ? prev : bars.at(-1)!.c) - 1 : null,
    yearChange: last / bars[0]!.c - 1,
    session: s.session,
    timezone: s.timezone,
    source: s.source,
    delayed: s.delayed,
    // the latest session's opening gap, when the source gives an opening price
    opened: bars.length > 1 && bars.at(-1)!.o != null ? { t: bars.at(-1)!.t, gap: bars.at(-1)!.o! / bars.at(-2)!.c - 1 } : null,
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
    if (!inst) throw new NoData("no public stock index for this country");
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
  const cur = await currencies().then((m) => m.size).catch((e) => `error: ${String(e).slice(0, 60)}`);
  return { ok, total: all.length, failing, currencies: cur };
}

/* ---- the public record of a past day ---- */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const unwiki = (t: string) =>
  t
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>|<ref[^>]*\/>/g, "")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "")
    .replace(/\[https?:\/\/\S+\]/g, "")
    .replace(/'{2,}/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * What the world recorded on a day too old for the outlets' feeds:
 * Wikipedia's Current Events page for that date (and the day before, which
 * is what a market opens to), read through its public API. Entries from the
 * business section, and any that name the country, come first.
 */
export async function dayRecord(date: string, iso: string) {
  const country = countryByIso.get(iso)?.name ?? "";
  const names = [country, ...(iso === "US" ? ["United States", "U.S.", "American"] : iso === "GB" ? ["United Kingdom", "British", "UK"] : [])].filter(Boolean);
  const days = [date, new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)];
  const pageOf = (d: string) => `Portal:Current_events/${d.slice(0, 4)}_${MONTHS[Number(d.slice(5, 7)) - 1]}_${Number(d.slice(8, 10))}`;
  const out: { text: string; url: string; source: string; day: string; score: number; why: string }[] = [];
  const read: { day: string; status: number }[] = [];
  for (const d of days) {
    const page = pageOf(d);
    const res = await fetch(`https://en.wikipedia.org/w/api.php?action=parse&format=json&prop=wikitext&formatversion=2&page=${encodeURIComponent(page)}`, {
      headers: { "user-agent": "BosleyGlobalDesk/2.0 (+https://bosley.asherin.com)", accept: "application/json" },
      signal: AbortSignal.timeout(9000),
    }).catch(() => null);
    read.push({ day: d, status: res?.status ?? 0 });
    if (!res?.ok) continue;
    const text = ((await res.json()) as { parse?: { wikitext?: string } }).parse?.wikitext ?? "";
    let section = "";
    for (const line of text.split("\n")) {
      // section headings are bold lines such as '''Business and economy'''
      const head = line.match(/^;?\s*'''([A-Z][A-Za-z ,&]+)'''\s*$/) ?? line.match(/^;\s*([A-Z][A-Za-z ,&]+)\s*$/);
      if (head) {
        section = head[1]!.trim();
        continue;
      }
      if (!/^\*+/.test(line) || !line.includes("[http")) continue; // an entry is a bullet that cites its source
      const link = line.match(/\[(https?:\/\/[^\s\]]+)/)?.[1];
      const source = unwiki(line.match(/\[https?:\/\/\S+\s+\(?([^\]]+?)\)?\]/)?.[1] ?? "").replace(/[()]/g, "").trim();
      const body = unwiki(line.replace(/^\*+\s*/, ""));
      if (body.length < 30) continue;
      const business = /business|econom/i.test(section);
      const named = names.some((n) => body.includes(n));
      const score = (business ? 2 : 0) + (named ? 3 : 0) + (MARKET_WORDS.test(body) ? 1 : 0) + (d === date ? 0.5 : 0);
      if (named || (business && MARKET_WORDS.test(body))) out.push({ text: body, url: link ?? `https://en.wikipedia.org/wiki/${page}`, source: source || "Wikipedia Current Events", day: d, score, why: named ? `names ${country}` : "world business that day" });
    }
  }
  out.sort((a, b) => b.score - a.score);
  return { date, read, items: out.slice(0, 5).map(({ score: _s, ...rest }) => rest), source: "Wikipedia, Portal:Current events", page: `https://en.wikipedia.org/wiki/${pageOf(date)}` };
}

/* ---- the world right now, in one answer ---- */

/** World pulse plus the day's moves on the benchmarks a briefing needs. */
export async function pulse() {
  // one benchmark from each part of the world, plus the two commodities everyone prices in
  const watch: [string, string][] = [["^N225", "Tokyo's Nikkei"], ["000001.SS", "Shanghai's composite"], ["^BSESN", "India's Sensex"], ["^GDAXI", "Germany's DAX"], ["^FTSE", "London's FTSE 100"], ["^J203.JO", "Johannesburg's all-share"], ["^BVSP", "Brazil's Ibovespa"], ["^GSPC", "New York's S&P 500"], ["^AXJO", "Sydney's ASX 200"], ["GC=F", "gold"], ["BZ=F", "Brent crude"]];
  const [counts, ...series] = await Promise.all([pulseCounts(), ...watch.map(([sym]) => yahoo(sym).catch(() => null))]);
  const markets = watch
    .map(([, name], k) => {
      const s = series[k];
      if (!s || s.bars.length < 2) return null;
      const last = s.last ?? s.bars.at(-1)!.c;
      const prev = Math.abs(s.bars.at(-1)!.c / last - 1) < 1e-6 ? s.bars.at(-2)!.c : s.bars.at(-1)!.c;
      return { name, last, change: last / prev - 1, day: s.bars.at(-1)!.t };
    })
    .filter((m): m is NonNullable<typeof m> => m != null);
  // today's counts are kept (one small file a day), and each country is set against its own last week
  const today = new Map(counts.countries.map((c) => [c.iso2, c.count]));
  await remember("pulse", dayKey(), { counts: Object.fromEntries(today), markets: markets.map((m) => ({ name: m.name, last: m.last, change: m.change })) });
  const past = (await recall<{ counts: Record<string, number> }>("pulse", 8)).filter((f) => f.key !== dayKey()).slice(-7);
  const odd = surprise(today, past.map((f) => new Map(Object.entries(f.body.counts))));
  const countries = counts.countries.map((c) => ({ ...c, usual: odd.get(c.iso2)?.usual ?? null, times: odd.get(c.iso2)?.times ?? null }));
  return { ...counts, countries, markets, days: past.length };
}

/* ---- is every source answering? ---- */

/**
 * One quick request to each upstream the desk depends on, timed. No reader
 * is involved and nothing is recorded: the answer is computed when asked.
 */
export async function health() {
  const targets: [string, string, string, Record<string, string>?][] = [
    ["News feeds", "BBC world feed", "https://feeds.bbci.co.uk/news/world/rss.xml"],
    ["News feeds", "Al Jazeera feed", "https://www.aljazeera.com/xml/rss/all.xml"],
    ["Markets", "Yahoo Finance public chart feed", "https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?range=5d&interval=1d"],
    ["Markets", "Coinbase Exchange", "https://api.exchange.coinbase.com/products/BTC-USD/ticker"],
    ["Markets", "European Central Bank reference rates", "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml"],
    ["Markets", "Bank for International Settlements", "https://stats.bis.org/api/v1/data/BIS,WS_XRU,1.0/D.JP.JPY.A?lastNObservations=1&detail=dataonly", { accept: SDMX_CSV }],
    ["Prediction markets", "Polymarket", "https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=1", { accept: "application/json" }],
    ["Prediction markets", "Kalshi", "https://api.elections.kalshi.com/trade-api/v2/markets?status=open&mve_filter=exclude&limit=1", { accept: "application/json" }],
    ["Prediction markets", "Manifold", "https://api.manifold.markets/v0/search-markets?term=&filter=open&contractType=BINARY&limit=1", { accept: "application/json" }],
    ["Chains", "mempool.space (Bitcoin)", "https://mempool.space/api/blocks/tip/height"],
    ["Chains", "DefiLlama", "https://api.llama.fi/v2/chains"],
    ["Economies", "World Bank", "https://api.worldbank.org/v2/country/WLD/indicator/SP.POP.TOTL?format=json&mrnev=1"],
    ["Record", "Wikipedia", "https://en.wikipedia.org/w/api.php?action=query&meta=siteinfo&format=json", { "user-agent": "BosleyGlobalDesk/2.0 (+https://bosley.asherin.com)" }],
    ["Live video", "DW English, the broadcaster's own stream", "https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8"],
    ["People", "Forbes real-time list", "https://www.forbes.com/forbesapi/person/rtb/0/position/true.json?limit=1&fields=rank", { accept: "application/json" }],
  ];
  const checks = await Promise.all(
    targets.map(async ([group, name, url, headers]) => {
      // one blip is not an outage: a source is shown as down only when a second try, a moment later, fails too
      const once = async () => {
        const t0 = Date.now();
        try {
          const res = await fetch(url, { headers: { "user-agent": BROWSER, accept: "*/*", ...headers }, signal: AbortSignal.timeout(9000) });
          await res.body?.cancel();
          return { group, name, ok: res.ok, ms: Date.now() - t0, note: res.ok ? null : `answered ${res.status}` };
        } catch (e) {
          return { group, name, ok: false, ms: Date.now() - t0, note: /timeout/i.test(String(e)) ? "did not answer in 9 seconds" : "could not be reached" };
        }
      };
      const first = await once();
      if (first.ok || /9 seconds/.test(first.note ?? "")) return first;
      await new Promise((r) => setTimeout(r, 1200));
      return once();
    }),
  );
  // each hour's result is kept, so the page can show the last day per source and its last error
  await remember("health", hourKey(), checks.map((c) => ({ name: c.name, ok: c.ok, note: c.note })), 10 * 60_000);
  const hours = (await recall<{ name: string; ok: boolean; note: string | null }[]>("health", 24)).map((f) => ({ hour: f.key, checks: f.body }));
  const history = Object.fromEntries(
    checks.map((c) => {
      const marks = hours.map((h) => ({ hour: h.hour, ok: h.checks.find((x) => x.name === c.name)?.ok ?? null }));
      const lastBad = [...hours].reverse().find((h) => h.checks.some((x) => x.name === c.name && !x.ok));
      return [c.name, { marks, lastError: lastBad ? { hour: lastBad.hour, note: lastBad.checks.find((x) => x.name === c.name)?.note ?? null } : null }];
    }),
  );
  return { checks, ok: checks.filter((c) => c.ok).length, total: checks.length, history };
}
