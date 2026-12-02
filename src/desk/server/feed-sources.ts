import { OUTLETS } from "../outlets";
import { keywords, named, overlap } from "../sides";
import { CHANNELS } from "../streams";
/**
 * Upstream sources for the Global Desk — straight from the origin wherever
 * one exists, the nearest public record where it does not. No API keys, no
 * paid tiers, no aggregator in the middle.
 *
 *   news wires   each publisher's / institution's own RSS or Atom feed
 *                (BBC, Al Jazeera, Guardian, NPR, France 24, DW, CNBC, Ars
 *                Technica, The Verge, CoinDesk, the Federal Reserve, the ECB,
 *                the Bank of England, the BIS, NASA, ESA, Nature…)
 *   news search  GDELT DOC 2.0 — an open index that links to the original
 *                article; `sourcecountry:` returns a nation's own press
 *   crypto       Coinbase Exchange public market data (the order books)
 *   bitcoin      mempool.space (a public Bitcoin node + explorer)
 *   ethereum     a public Ethereum JSON-RPC node, read directly
 *   defi         DefiLlama (compiled from on-chain contracts)
 *   fx           the European Central Bank's own reference-rate files
 *   macro/tech   the World Bank's own indicator API
 *   policy rates the Bank for International Settlements' own data portal
 *
 * Every upstream is named here. The handler never fetches a URL that came
 * from the browser, so this cannot be turned into an open proxy.
 */

const UA = "Mozilla/5.0 (compatible; BosleyGlobalDesk/2.0; +https://bosley.asherin.com)";
const TIMEOUT = 9000;

async function get(url: string, accept = "application/json", init: RequestInit = {}, timeout = TIMEOUT): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { "user-agent": UA, accept, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res;
}
const getJson = async <T = unknown>(url: string): Promise<T> => (await get(url)).json() as Promise<T>;
const getText = async (url: string, accept = "application/rss+xml, application/atom+xml, application/xml, text/xml") => (await get(url, accept)).text();

/* =================================================================== news */

export interface NewsItem {
  title: string;
  url: string;
  source: string;
  published: string | null;
  /** first lines of the story, used to match a state or city; not shown */
  summary?: string;
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#8217;|&rsquo;/g, "’")
    .replace(/&#8216;|&lsquo;/g, "‘")
    .replace(/&#8220;|&ldquo;/g, "“")
    .replace(/&#8221;|&rdquo;/g, "”")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8212;|&mdash;/g, "—")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const tag = (xml: string, names: string[]) => {
  for (const name of names) {
    const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
    if (m && m[1].trim()) return decode(m[1]);
  }
  return "";
};

function toIso(d: string): string | null {
  if (!d) return null;
  const t = Date.parse(d);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** RSS 2.0, RSS 1.0 (RDF) and Atom, from the publisher's own feed. */
function parseFeed(xml: string, publisher: string): NewsItem[] {
  const out: NewsItem[] = [];
  const atom = /<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);
  const blocks = atom ? xml.split(/<entry[\s>]/i).slice(1) : xml.split(/<item[\s>]/i).slice(1);
  for (const raw of blocks) {
    const b = raw.split(atom ? /<\/entry>/i : /<\/item>/i)[0];
    const title = tag(b, ["title"]);
    let url = "";
    if (atom) {
      const alt = b.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i) ?? b.match(/<link[^>]*href=["']([^"']+)["']/i);
      url = alt ? decode(alt[1]) : "";
    } else {
      url = tag(b, ["link", "guid"]);
      if (!/^https?:\/\//.test(url)) {
        const rdf = raw.match(/rdf:about=["']([^"']+)["']/i);
        if (rdf) url = rdf[1];
      }
    }
    url = url.replace(/^http:\/\//, "https://");
    const date = tag(b, ["pubDate", "published", "updated", "dc:date"]);
    if (!title || !/^https:\/\//.test(url)) continue;
    const summary = tag(b, ["description", "summary", "content:encoded", "content"]).slice(0, 320);
    out.push({ title, url, source: publisher, published: toIso(date), summary });
  }
  return out;
}

/**
 * One read of each publisher's feed per two minutes, shared by everything
 * that needs it (the wires, a nation's outlets, a state or city filter, the
 * other side). A reader changing filters never causes another request to a
 * publisher, and many readers at once cause one.
 */
const FEED_TTL = 120_000;
const feedMemo = new Map<string, { at: number; items: NewsItem[] }>();
const feedFlight = new Map<string, Promise<NewsItem[]>>();

function readFeed(url: string, publisher: string): Promise<NewsItem[]> {
  const hit = feedMemo.get(url);
  if (hit && Date.now() - hit.at < FEED_TTL) return Promise.resolve(hit.items);
  const running = feedFlight.get(url);
  if (running) return running;
  const p = getText(url)
    .then((xml) => {
      const items = parseFeed(xml, publisher);
      feedMemo.set(url, { at: Date.now(), items });
      return items;
    })
    .catch((e) => {
      // a publisher that stumbles keeps its last good read for an hour
      if (hit && Date.now() - hit.at < 3_600_000) return hit.items;
      throw e;
    })
    .finally(() => feedFlight.delete(url));
  feedFlight.set(url, p);
  return p;
}

/** Each wire is a set of first-party feeds: the publisher or institution itself. */
export const WIRES: Record<string, [string, string][]> = {
  world: [
    ["BBC News", "https://feeds.bbci.co.uk/news/world/rss.xml"],
    ["Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml"],
    ["The Guardian", "https://www.theguardian.com/world/rss"],
    ["NPR", "https://feeds.npr.org/1004/rss.xml"],
    ["France 24", "https://www.france24.com/en/rss"],
    ["DW", "https://rss.dw.com/rdf/rss-en-world"],
    ["The New York Times", "https://rss.nytimes.com/services/xml/rss/nyt/World.xml"],
  ],
  business: [
    ["BBC News", "https://feeds.bbci.co.uk/news/business/rss.xml"],
    ["CNBC", "https://www.cnbc.com/id/100003114/device/rss/rss.html"],
    ["The Guardian", "https://www.theguardian.com/business/rss"],
    ["The New York Times", "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml"],
    ["DW", "https://rss.dw.com/rdf/rss-en-bus"],
  ],
  tech: [
    ["Ars Technica", "https://feeds.arstechnica.com/arstechnica/index"],
    ["The Verge", "https://www.theverge.com/rss/index.xml"],
    ["TechCrunch", "https://techcrunch.com/feed/"],
    ["BBC News", "https://feeds.bbci.co.uk/news/technology/rss.xml"],
    ["MIT Technology Review", "https://www.technologyreview.com/feed/"],
  ],
  crypto: [
    ["CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/"],
    ["Cointelegraph", "https://cointelegraph.com/rss"],
    ["Decrypt", "https://decrypt.co/feed"],
    ["Bitcoin Magazine", "https://bitcoinmagazine.com/.rss/full/"],
  ],
  centralbanks: [
    ["Federal Reserve", "https://www.federalreserve.gov/feeds/press_all.xml"],
    ["European Central Bank", "https://www.ecb.europa.eu/rss/press.html"],
    ["Bank of England", "https://www.bankofengland.co.uk/rss/news"],
    ["BIS", "https://www.bis.org/doclist/all_pressrels.rss"],
  ],
  science: [
    ["Nature", "https://www.nature.com/nature.rss"],
    ["ScienceDaily", "https://www.sciencedaily.com/rss/top/science.xml"],
    ["Phys.org", "https://phys.org/rss-feed/"],
  ],
  agencies: [
    ["NASA", "https://www.nasa.gov/news-release/feed/"],
    ["ESA", "https://www.esa.int/rssfeed/TopNews"],
  ],
};

export async function wire(name: string): Promise<{ items: NewsItem[]; via: string }> {
  const feeds = WIRES[name];
  if (!feeds) throw new Error("unknown wire");
  const results = await Promise.allSettled(feeds.map(([pub, url]) => readFeed(url, pub)));
  const ok = feeds.filter((_, i) => results[i].status === "fulfilled").map(([p]) => p);
  // Interleave publishers so no single feed floods the top, then order by time.
  // at most ten from any one publisher, so a prolific feed can't flood the wire
  const lists = results.map((r) => (r.status === "fulfilled" ? [...r.value].sort((a, b) => (b.published ?? "").localeCompare(a.published ?? "")).slice(0, 10) : []));
  const seen = new Set<string>();
  const items = lists
    .flat()
    .filter((i) => {
      const k = i.title.toLowerCase().slice(0, 80);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""))
    .slice(0, 50);
  if (!items.length) throw new Error("no feed answered");
  return { items, via: ok.join(" · ") };
}

const GDELT_DATE = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;

/** GDELT rejects terms under three letters and un-parenthesised ORs. */
function gdeltQuery(q: string): string {
  const parts = q.match(/"[^"]+"|\(|\)|[^\s()]+/g) ?? [];
  const kept = parts.filter((p) => p.startsWith('"') || p === "(" || p === ")" || p === "OR" || p.replace(/[^\p{L}\p{N}]/gu, "").length >= 3);
  let s = kept.join(" ").replace(/\(\s*OR\s*/g, "(").replace(/\s*OR\s*\)/g, ")").replace(/\(\s*\)/g, "").replace(/(OR\s*)+$/g, "").trim();
  if (/\sOR\s/.test(s) && !s.includes("(")) s = `(${s})`;
  return s;
}

/**
 * When the GDELT index is slow or refuses, search the first-party wires this
 * relay already reads (every publisher and institution feed above) instead.
 * Quoted phrases must appear; other words are any-of. A source country
 * matches by name inside the headline.
 */
async function wireSearch(q: string, sourceCountry: string): Promise<{ items: NewsItem[]; via: string }> {
  const phrases = (q.match(/"([^"]+)"/g) ?? []).map((p) => p.slice(1, -1).toLowerCase());
  const words = q
    .replace(/"[^"]+"/g, " ")
    .split(/[\s()]+/)
    .filter((w) => w && w !== "OR" && w.replace(/[^\p{L}\p{N}]/gu, "").length >= 3)
    .map((w) => w.toLowerCase());
  const lists = await Promise.allSettled(Object.keys(WIRES).map((w) => wire(w)));
  const seen = new Set<string>();
  const pool = lists.flatMap((r) => (r.status === "fulfilled" ? r.value.items : []));
  const items = pool
    .filter((i) => {
      const t = i.title.toLowerCase();
      const compact = t.replace(/[^a-z]/g, "");
      if (sourceCountry && !compact.includes(sourceCountry)) return false;
      if (phrases.length && !phrases.some((p) => t.includes(p))) return false;
      if (!phrases.length && words.length && !words.some((w) => t.includes(w))) return false;
      if (seen.has(i.url)) return false;
      seen.add(i.url);
      return true;
    })
    .sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""))
    .slice(0, 40);
  return { items, via: "the publishers' and institutions' own feeds" };
}

export async function search(q: string, sourceCountry: string, window: string): Promise<{ items: NewsItem[]; via: string }> {
  try {
    const found = await gdelt(q, sourceCountry, window);
    if (found.items.length) return found;
  } catch {
    /* fall through to the first-party wires */
  }
  return wireSearch(q, sourceCountry);
}

async function gdelt(q: string, sourceCountry: string, window: string): Promise<{ items: NewsItem[]; via: string }> {
  const query = [gdeltQuery(q), sourceCountry ? `sourcecountry:${sourceCountry}` : "", "sourcelang:english"].filter(Boolean).join(" ");
  const span = { "1h": "1h", "12h": "12h", "1d": "24h", "2d": "2d", "7d": "7d" }[window] ?? "2d";
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query)}&mode=artlist&format=json&maxrecords=50&sort=datedesc&timespan=${span}`;
  // GDELT is often slow to answer; give it longer than the first-party feeds.
  const text = await (await get(url, "application/json", {}, 16_000)).text();
  let data: { articles?: { title: string; url: string; domain: string; seendate: string }[] };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(text.slice(0, 120) || "GDELT refused the query");
  }
  const seen = new Set<string>();
  const items = (data.articles ?? [])
    .filter((a) => /^https?:\/\//.test(a.url))
    .filter((a) => {
      const k = a.title.toLowerCase().slice(0, 80);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((a) => {
      const m = a.seendate?.match(GDELT_DATE);
      return {
        title: decode(a.title),
        url: a.url.replace(/^http:/, "https:"),
        source: a.domain.replace(/^www\./, ""),
        published: m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z` : null,
      };
    });
  return { items, via: "original publishers via the GDELT index" };
}

/* ================================================================= crypto */

const CB = "https://api.exchange.coinbase.com";
let currencyNames: { at: number; map: Map<string, string> } | null = null;

async function names(): Promise<Map<string, string>> {
  if (currencyNames && Date.now() - currencyNames.at < 86_400_000) return currencyNames.map;
  const list = await getJson<{ id: string; name: string }[]>(`${CB}/currencies`).catch(() => []);
  currencyNames = { at: Date.now(), map: new Map(list.map((c) => [c.id, c.name])) };
  return currencyNames.map;
}

const STABLE = new Set(["USDT", "USDC", "DAI", "PYUSD", "EURC", "GUSD", "PAX", "USDS", "GYEN"]);

/** Bitcoin's issuance is a schedule, so supply follows from block height. */
export function btcSupply(height: number) {
  let supply = 0;
  let reward = 50;
  let h = height + 1;
  while (h > 0 && reward > 1e-8) {
    const n = Math.min(h, 210_000);
    supply += n * reward;
    h -= n;
    reward /= 2;
  }
  return supply;
}

export async function crypto() {
  const [stats, nm] = await Promise.all([
    getJson<Record<string, { stats_24hour?: { open: string; high: string; low: string; last: string; volume: string } }>>(`${CB}/products/stats`),
    names(),
  ]);
  const rows = Object.entries(stats)
    .filter(([id, s]) => id.endsWith("-USD") && s.stats_24hour && Number(s.stats_24hour.last) > 0)
    .map(([id, s]) => {
      const t = s.stats_24hour!;
      const base = id.slice(0, -4);
      const last = Number(t.last);
      const open = Number(t.open);
      return {
        id,
        symbol: base,
        name: nm.get(base) ?? base,
        price: last,
        open,
        high: Number(t.high),
        low: Number(t.low),
        volumeUsd: Number(t.volume) * last,
        h24: open > 0 ? (last / open - 1) * 100 : null,
        stable: STABLE.has(base),
      };
    })
    .sort((a, b) => b.volumeUsd - a.volumeUsd)
    .slice(0, 100);

  // Seven days of hourly candles for the most-traded twenty (newest first from the API).
  const top = rows.filter((r) => !r.stable).slice(0, 20);
  const candles = await Promise.all(
    top.map((r) =>
      getJson<[number, number, number, number, number, number][]>(`${CB}/products/${r.id}/candles?granularity=3600`)
        .then((c) => c.slice(0, 168).reverse())
        .catch(() => []),
    ),
  );
  const spark = new Map<string, { spark: number[]; h1: number | null; d7: number | null }>();
  top.forEach((r, i) => {
    const closes = candles[i].map((c) => c[4]);
    const n = closes.length;
    spark.set(r.id, {
      spark: closes.filter((_, k) => k % 3 === 0 || k === n - 1),
      h1: n > 1 ? (closes[n - 1] / closes[n - 2] - 1) * 100 : null,
      d7: n > 1 ? (closes[n - 1] / closes[0] - 1) * 100 : null,
    });
  });

  const totalVolume = rows.reduce((s, r) => s + r.volumeUsd, 0);
  return {
    venue: "Coinbase Exchange",
    totalVolume,
    coins: rows.map((r, i) => ({ ...r, rank: i + 1, spark: spark.get(r.id)?.spark ?? [], h1: spark.get(r.id)?.h1 ?? null, d7: spark.get(r.id)?.d7 ?? null })),
  };
}

/* ================================================================= chains */

const ETH_RPC = ["https://ethereum-rpc.publicnode.com", "https://cloudflare-eth.com"];

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  let last: unknown;
  for (const url of ETH_RPC) {
    try {
      const res = await get(url, "application/json", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      const body = (await res.json()) as { result?: T; error?: { message: string } };
      if (body.error) throw new Error(body.error.message);
      return body.result as T;
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error("ethereum node");
}

async function ethereum() {
  const [gas, block] = await Promise.all([
    rpc<string>("eth_gasPrice", []),
    rpc<{ number: string; timestamp: string; baseFeePerGas?: string; gasUsed: string; gasLimit: string; transactions: string[] }>("eth_getBlockByNumber", ["latest", false]),
  ]);
  const gwei = (hex?: string) => (hex ? Number(BigInt(hex)) / 1e9 : null);
  return {
    height: Number(block.number),
    time: Number(block.timestamp),
    txs: block.transactions.length,
    gasPriceGwei: gwei(gas),
    baseFeeGwei: gwei(block.baseFeePerGas),
    utilization: Number(BigInt(block.gasUsed)) / Number(BigInt(block.gasLimit)),
  };
}

export async function chain() {
  const base = "https://mempool.space/api";
  const [fees, blocks, mempool, difficulty, hashrate, eth] = await Promise.all([
    getJson<Record<string, number>>(`${base}/v1/fees/recommended`),
    getJson<{ id: string; height: number; timestamp: number; tx_count: number; size: number; extras?: { pool?: { name?: string }; totalFees?: number; medianFee?: number } }[]>(
      `${base}/v1/blocks`,
    ),
    getJson<{ count: number; vsize: number; total_fee: number }>(`${base}/mempool`),
    getJson<Record<string, number>>(`${base}/v1/difficulty-adjustment`).catch(() => null),
    getJson<{ currentHashrate: number; currentDifficulty: number; hashrates?: { timestamp: number; avgHashrate: number }[] }>(
      `${base}/v1/mining/hashrate/1m`,
    ).catch(() => null),
    ethereum().catch(() => null),
  ]);
  const height = blocks[0]?.height ?? 0;
  return {
    fees,
    mempool,
    difficulty,
    supply: height ? btcSupply(height) : null,
    eth,
    hashrate: hashrate
      ? {
          current: hashrate.currentHashrate,
          difficulty: hashrate.currentDifficulty,
          series: (hashrate.hashrates ?? []).map((h) => [h.timestamp, h.avgHashrate] as [number, number]),
        }
      : null,
    blocks: blocks.slice(0, 10).map((b) => ({
      height: b.height,
      id: b.id,
      time: b.timestamp,
      txs: b.tx_count,
      size: b.size,
      pool: b.extras?.pool?.name ?? null,
      fees: b.extras?.totalFees ?? null,
      medianFee: b.extras?.medianFee ?? null,
    })),
  };
}

export async function defi() {
  const [chains, stables, history] = await Promise.all([
    getJson<{ name: string; tvl: number; tokenSymbol: string | null }[]>("https://api.llama.fi/v2/chains"),
    getJson<{ peggedAssets: { name: string; symbol: string; circulating?: { peggedUSD?: number } }[] }>(
      "https://stablecoins.llama.fi/stablecoins?includePrices=false",
    ).catch(() => null),
    getJson<{ date: number; tvl: number }[]>("https://api.llama.fi/v2/historicalChainTvl").catch(() => null),
  ]);
  const top = chains.filter((c) => c.tvl > 0).sort((a, b) => b.tvl - a.tvl);
  const stableList = (stables?.peggedAssets ?? [])
    .map((s) => ({ name: s.name, symbol: s.symbol, supply: s.circulating?.peggedUSD ?? 0 }))
    .sort((a, b) => b.supply - a.supply);
  return {
    totalTvl: top.reduce((s, c) => s + c.tvl, 0),
    chains: top.slice(0, 24).map((c) => ({ name: c.name, tvl: c.tvl, token: c.tokenSymbol })),
    stablecoins: stableList.slice(0, 12),
    stableSupply: stableList.reduce((s, c) => s + c.supply, 0),
    history: (history ?? []).slice(-365).filter((_, i, a) => i % 3 === 0 || i === a.length - 1).map((h) => [h.date, h.tvl] as [number, number]),
  };
}

/* ===================================================================== fx */

const FX_TRACK = ["EUR", "GBP", "JPY", "CNY", "CHF", "CAD", "AUD", "INR", "BRL", "MXN", "KRW", "ZAR"];

/** The ECB publishes euro reference rates; re-based here to the US dollar. */
function ecbDays(xml: string): { date: string; rates: Record<string, number> }[] {
  const days: { date: string; rates: Record<string, number> }[] = [];
  for (const block of xml.split(/<Cube\s+time=/i).slice(1)) {
    const date = block.match(/^["'](\d{4}-\d{2}-\d{2})["']/)?.[1];
    if (!date) continue;
    const rates: Record<string, number> = { EUR: 1 };
    for (const m of block.matchAll(/currency=["']([A-Z]{3})["']\s+rate=["']([\d.]+)["']/g)) rates[m[1]] = Number(m[2]);
    days.push({ date, rates });
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

const perUsd = (r: Record<string, number>) => {
  const usd = r.USD;
  if (!usd) return null;
  const out: Record<string, number> = {};
  for (const [c, v] of Object.entries(r)) if (c !== "USD") out[c] = v / usd;
  return out;
};

export async function fx() {
  const xml = await getText("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml", "application/xml, text/xml");
  const days = ecbDays(xml);
  if (!days.length) throw new Error("ECB file shape");
  const latest = days[days.length - 1];
  const series: Record<string, [string, number][]> = {};
  for (const c of FX_TRACK) {
    series[c] = days
      .map((d) => [d.date, perUsd(d.rates)?.[c]] as [string, number | undefined])
      .filter((p): p is [string, number] => p[1] != null);
  }
  return { base: "USD", source: "European Central Bank", updated: latest.date, rates: perUsd(latest.rates) ?? {}, series };
}

/* ============================================================= world bank */

interface WbRow {
  countryiso3code: string;
  date: string;
  value: number | null;
}
interface WbCountry {
  id: string;
  iso2Code: string;
  name: string;
  region: { id: string; value: string };
  incomeLevel: { value: string };
  capitalCity: string;
}

let countryCache: { at: number; list: WbCountry[] } | null = null;

async function wbCountries(): Promise<WbCountry[]> {
  if (countryCache && Date.now() - countryCache.at < 86_400_000) return countryCache.list;
  const [, list] = await getJson<[unknown, WbCountry[]]>("https://api.worldbank.org/v2/country?format=json&per_page=400");
  const real = list.filter((c) => c.region?.value && c.region.value !== "Aggregates");
  countryCache = { at: Date.now(), list: real };
  return real;
}

async function wbIndicator(code: string): Promise<Map<string, { v: number; y: string }>> {
  const [, rows] = await getJson<[unknown, WbRow[] | null]>(
    `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&mrnev=1&per_page=20000`,
  );
  const out = new Map<string, { v: number; y: string }>();
  for (const r of rows ?? []) if (r.value != null && r.countryiso3code) out.set(r.countryiso3code, { v: r.value, y: r.date });
  return out;
}

async function wbTable(indicators: Record<string, string>) {
  const keys = Object.keys(indicators);
  const [countries, ...maps] = await Promise.all([
    wbCountries(),
    ...keys.map((k) => wbIndicator(indicators[k]).catch(() => new Map<string, { v: number; y: string }>())),
  ]);
  return countries.map((c) => {
    const row: Record<string, unknown> = {
      iso3: c.id,
      iso2: c.iso2Code,
      name: c.name,
      region: c.region.value.trim(),
      income: c.incomeLevel?.value ?? "",
      capital: c.capitalCity,
    };
    keys.forEach((k, i) => {
      const hit = maps[i].get(c.id);
      row[k] = hit ? hit.v : null;
      if (hit) row[`${k}Year`] = hit.y;
    });
    return row;
  });
}

export const macro = () =>
  wbTable({
    gdp: "NY.GDP.MKTP.CD",
    growth: "NY.GDP.MKTP.KD.ZG",
    perCapita: "NY.GDP.PCAP.CD",
    inflation: "FP.CPI.TOTL.ZG",
    unemployment: "SL.UEM.TOTL.ZS",
    debt: "GC.DOD.TOTL.GD.ZS",
    population: "SP.POP.TOTL",
    trade: "NE.TRD.GNFS.ZS",
  });

export const tech = () =>
  wbTable({
    rnd: "GB.XPD.RSDV.GD.ZS",
    researchers: "SP.POP.SCIE.RD.P6",
    hightech: "TX.VAL.TECH.MF.ZS",
    internet: "IT.NET.USER.ZS",
    patents: "IP.PAT.RESD",
    articles: "IP.JRN.ARTC.SC",
  });

async function bisPolicyRates() {
  const text = await getText(
    "https://stats.bis.org/api/v1/data/BIS,WS_CBPOL,1.0/M.?lastNObservations=13&detail=dataonly",
    "application/vnd.sdmx.data+csv;version=1.0.0",
  );
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].split(",").map((h) => h.replace(/"/g, "").trim());
  const ia = head.indexOf("REF_AREA");
  const it = head.indexOf("TIME_PERIOD");
  const iv = head.indexOf("OBS_VALUE");
  if (ia < 0 || it < 0 || iv < 0) throw new Error("bis shape");
  const by = new Map<string, [string, number][]>();
  for (const line of lines.slice(1)) {
    const cells = line.split(",").map((c) => c.replace(/"/g, "").trim());
    const v = Number(cells[iv]);
    if (!cells[ia] || !Number.isFinite(v)) continue;
    if (!by.has(cells[ia])) by.set(cells[ia], []);
    by.get(cells[ia])!.push([cells[it], v]);
  }
  return [...by.entries()].map(([area, obs]) => {
    obs.sort((a, b) => a[0].localeCompare(b[0]));
    return { area, latest: obs[obs.length - 1][1], period: obs[obs.length - 1][0], yearAgo: obs[0][1], series: obs.map((o) => o[1]) };
  });
}

export async function banks() {
  const [table, policy] = await Promise.all([
    wbTable({
      capital: "FB.BNK.CAPA.ZS",
      npl: "FB.AST.NPER.ZS",
      lending: "FR.INR.LEND",
      realRate: "FR.INR.RINR",
      reserves: "FI.RES.TOTL.CD",
      credit: "FS.AST.PRVT.GD.ZS",
      broadMoney: "FM.LBL.BMNY.GD.ZS",
    }),
    bisPolicyRates().catch(() => []),
  ]);
  return { table, policy };
}

/* ============================================================ nations' outlets */


const placeMatch = (place: string) => {
  const p = place.toLowerCase().trim();
  return (i: NewsItem) => !p || i.title.toLowerCase().includes(p) || (i.summary ?? "").toLowerCase().includes(p);
};

/**
 * A nation's own newsrooms. `ids` picks which outlets (all when empty);
 * `place` narrows to a state, province or city named in the headline or the
 * story's first lines. With no catalogued outlets, every feed the desk reads
 * is searched for stories naming the country (and the place).
 */
export async function outlets(country: string, ids: string[], place: string, countryName: string) {
  const all = OUTLETS[country] ?? [];
  const chosen = ids.length ? all.filter((x) => ids.includes(x.id)) : all;
  if (!chosen.length) {
    const fallback = await wireSearch(countryName ? `"${countryName}"` : "", "");
    const items = fallback.items.filter(placeMatch(place));
    return { items: items.map(strip), via: "world outlets that name it", outlets: [] as { id: string; ok: boolean; count: number }[] };
  }
  const results = await Promise.allSettled(chosen.map((x) => readFeed(x.url, x.name)));
  const status = chosen.map((x, i) => {
    const r = results[i]!;
    return { id: x.id, ok: r.status === "fulfilled" && r.value.length > 0, count: r.status === "fulfilled" ? r.value.length : 0 };
  });
  const seen = new Set<string>();
  const items = results
    .flatMap((r) => (r.status === "fulfilled" ? r.value.slice(0, place ? 60 : 20) : []))
    .filter(placeMatch(place))
    .filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)))
    .sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""))
    .slice(0, 60);
  return { items: items.map(strip), via: chosen.map((x) => x.name).join(" · "), outlets: status };
}

const strip = ({ summary: _s, ...rest }: NewsItem) => rest;

/* ================================================================ pulse */

/**
 * Which countries the world's wires are talking about right now: every
 * headline on every wire from the last day, counted once for each country
 * it names. A count of headlines, not a judgement of importance.
 */
export async function pulseCounts() {
  const lists = await Promise.allSettled(Object.keys(WIRES).map((w) => wire(w)));
  const seen = new Set<string>();
  const pool = lists
    .flatMap((r) => (r.status === "fulfilled" ? r.value.items : []))
    .filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)))
    .filter((i) => !i.published || Date.now() - Date.parse(i.published) < 36 * 3_600_000);
  const by = new Map<string, NewsItem[]>();
  for (const item of pool) for (const iso of new Set(named(item.title))) by.set(iso, [...(by.get(iso) ?? []), item]);
  const countries = [...by.entries()]
    .map(([iso2, items]) => ({
      iso2,
      count: items.length,
      top: items
        .sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""))
        .slice(0, 2)
        .map(strip),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 24);
  return { countries, read: pool.length, outlets: new Set(pool.map((i) => i.source)).size };
}

/* ============================================================ other side */

/** Every story a nation's own newsrooms carry right now, summaries included. */
export const pressOf = (country: string) => press(country);

async function press(country: string): Promise<NewsItem[]> {
  const res = await Promise.allSettled((OUTLETS[country] ?? []).map((x) => readFeed(x.url, x.name)));
  return res.flatMap((r) => (r.status === "fulfilled" ? r.value.slice(0, 60) : []));
}

/**
 * The same story as another nation's own press tells it: that country's
 * newsrooms, ranked by how many meaning words they share with the headline.
 * Two shared words at least, so an unrelated story is never passed off as
 * the other side; when nothing qualifies the answer says so.
 */
export async function counter(country: string, q: string) {
  const want = keywords(q);
  const items = await press(country);
  const seen = new Set<string>();
  const ranked = items
    .filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)))
    .map((i) => {
      const inTitle = overlap(want, keywords(i.title));
      const inBody = overlap(want, keywords(`${i.title} ${i.summary ?? ""}`));
      return { i, shared: inBody.shared, score: inTitle.score * 1.5 + inBody.score };
    })
    .filter((x) => x.shared >= 2)
    .sort((a, b) => b.score - a.score || (b.i.published ?? "").localeCompare(a.i.published ?? ""))
    .slice(0, 3)
    .map(({ i }) => ({ ...strip(i), summary: (i.summary ?? "").slice(0, 280) || null }));
  return { items: ranked, via: (OUTLETS[country] ?? []).map((x) => x.name).join(" · "), read: items.length };
}

/**
 * Health of every catalogued outlet feed (and the wires), 150 at a time so
 * each sweep fits the function limit: which answer, with how many stories.
 */
export async function pubcheck(part = 0) {
  const list = Object.entries(OUTLETS).flatMap(([country, xs]) => xs.map((x) => ({ country, ...x })));
  const wires = Object.entries(WIRES).flatMap(([w, xs]) => xs.map(([name, url]) => ({ country: `wire:${w}`, id: name, name, url })));
  const every = [...list, ...wires];
  const all = every.slice(part * 150, part * 150 + 150);
  const failing: { country: string; id: string; error: string }[] = [];
  let ok = 0;
  let next = 0;
  const worker = async () => {
    while (next < all.length) {
      const x = all[next++]!;
      try {
        const res = await fetch(x.url, { headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*" }, signal: AbortSignal.timeout(7000) });
        if (!res.ok) throw new Error(`http ${res.status}`);
        const count = parseFeed(await res.text(), x.name).length;
        if (count > 0) ok++;
        else failing.push({ country: x.country, id: x.id, error: "no stories" });
      } catch (e) {
        failing.push({ country: x.country, id: x.id, error: String((e as Error)?.message ?? e).slice(0, 60) });
      }
    }
  };
  await Promise.all(Array.from({ length: 50 }, worker));
  return { part, parts: Math.ceil(every.length / 150), ok, total: all.length, failing };
}

/**
 * Upkeep: which keyless market-data sources answer this server. A fixed
 * list; nothing from the browser is ever fetched.
 */
export async function probe() {
  const targets: [string, string, Record<string, string>?][] = [
    ["yahoo-daily", "https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?range=1mo&interval=1d"],
    ["yahoo-intraday", "https://query2.finance.yahoo.com/v8/finance/chart/%5EN225?range=5d&interval=15m"],
    ["yahoo-fx", "https://query1.finance.yahoo.com/v8/finance/chart/USDJPY%3DX?range=5d&interval=1d"],
    ["stooq-daily", "https://stooq.com/q/d/l/?s=%5Espx&i=d"],
    ["stooq-light", "https://stooq.com/q/l/?s=%5Edax&f=sd2t2ohlcv&h&e=csv"],
    ["fred-sp500", "https://fred.stlouisfed.org/graph/fredgraph.csv?id=SP500&cosd=2026-10-01"],
    ["fred-nikkei", "https://fred.stlouisfed.org/graph/fredgraph.csv?id=NIKKEI225&cosd=2026-10-01"],
    ["fred-dgs10", "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=2026-10-01"],
    ["fred-brent", "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DCOILBRENTEU&cosd=2026-10-01"],
    ["bis-xru", "https://stats.bis.org/api/v1/data/BIS,WS_XRU,1.0/D.JP.JPY.A?lastNObservations=5&detail=dataonly", { accept: "application/vnd.sdmx.data+csv;version=1.0.0" }],
    ["bis-xru-all", "https://stats.bis.org/api/v1/data/BIS,WS_XRU,1.0/D..?lastNObservations=1&detail=dataonly", { accept: "application/vnd.sdmx.data+csv;version=1.0.0" }],
    ["lbma-gold", "https://prices.lbma.org.uk/json/gold_pm.json"],
    ["ecb-exr", "https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?lastNObservations=5&format=csvdata"],
    ["ecb-yield", "https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y?lastNObservations=5&format=csvdata"],
    ["treasury", "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026&page&_format=csv"],
    ["nasdaq", "https://api.nasdaq.com/api/quote/COMP/chart?assetclass=index"],
    ["gdelt-dated", "https://api.gdeltproject.org/api/v2/doc/doc?query=nikkei%20sourcecountry:japan&mode=artlist&format=json&maxrecords=5&startdatetime=20261120000000&enddatetime=20261121000000"],
    ["eia-none", "https://www.eia.gov/dnav/pet/hist_xls/RBRTEd.xls"],
    ["oecd-shares", "https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_FINMARK,/JPN.M.SHARE......?lastNObservations=3&format=csvfile"],
    ["worldbank-pink", "https://thedocs.worldbank.org/en/doc/5d903e848db1d1b83e0ec8f744e55570-0350012021/related/CMO-Historical-Data-Monthly.xlsx"],
  ];
  const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
  return Promise.all(
    targets.map(async ([id, url, headers]) => {
      try {
        const res = await fetch(url, { headers: { "user-agent": BROWSER_UA, accept: "*/*", ...headers }, signal: AbortSignal.timeout(12000) });
        const text = (res.headers.get("content-type") ?? "").match(/sheet|excel|octet/) ? "[binary]" : await res.text();
        return { id, status: res.status, type: res.headers.get("content-type"), bytes: text.length, head: text.slice(0, 260) };
      } catch (e) {
        return { id, error: String((e as Error)?.message ?? e).slice(0, 80) };
      }
    }),
  );
}

/* ============================================================== wealth */

async function wbWorld(code: string): Promise<{ v: number; y: string } | null> {
  const [, rows] = await getJson<[unknown, WbRow[] | null]>(`https://api.worldbank.org/v2/country/WLD/indicator/${code}?format=json&mrnev=1`);
  const r = rows?.[0];
  return r && r.value != null ? { v: r.value, y: r.date } : null;
}

/**
 * Measured wealth from the World Bank's own series:
 *  equity  — market capitalisation of listed domestic companies (CM.MKT.LCAP.CD)
 *  liquid  — broad money (currency + deposits), % of GDP × GDP (FM.LBL.BMNY.GD.ZS × NY.GDP.MKTP.CD)
 *  reserves — total reserves including gold (FI.RES.TOTL.CD)
 * Each figure is the latest year the country reported; the year travels with it.
 */
export async function wealth() {
  const [rows, wEquity, wBroadPct, wGdp, wReserves, wPop] = await Promise.all([
    wbTable({ equity: "CM.MKT.LCAP.CD", broadPct: "FM.LBL.BMNY.GD.ZS", gdp: "NY.GDP.MKTP.CD", reserves: "FI.RES.TOTL.CD", population: "SP.POP.TOTL" }),
    wbWorld("CM.MKT.LCAP.CD").catch(() => null),
    wbWorld("FM.LBL.BMNY.GD.ZS").catch(() => null),
    wbWorld("NY.GDP.MKTP.CD").catch(() => null),
    wbWorld("FI.RES.TOTL.CD").catch(() => null),
    wbWorld("SP.POP.TOTL").catch(() => null),
  ]);
  const table: Record<string, unknown>[] = rows.map((r) => {
    const gdp = typeof r.gdp === "number" ? r.gdp : null;
    const pct = typeof r.broadPct === "number" ? r.broadPct : null;
    return { ...r, liquid: gdp != null && pct != null ? (gdp * pct) / 100 : null, liquidYear: r.broadPctYear ?? null };
  });
  const sum = (k: string) => table.reduce((s: number, r) => s + (typeof r[k] === "number" ? (r[k] as number) : 0), 0);
  return {
    world: {
      equity: wEquity?.v ?? sum("equity"),
      equityYear: wEquity?.y ?? null,
      liquid: wBroadPct && wGdp ? (wBroadPct.v * wGdp.v) / 100 : sum("liquid"),
      liquidYear: wBroadPct?.y ?? null,
      reserves: wReserves?.v ?? sum("reserves"),
      reservesYear: wReserves?.y ?? null,
      gdp: wGdp?.v ?? sum("gdp"),
      population: wPop?.v ?? sum("population"),
      source: "World Bank",
    },
    table,
  };
}

/* ====================================================== living & safety */

/**
 * Where life costs least, and where it is safest, measured the same way in
 * every country (World Bank):
 *  priceLevel — the price level ratio: GDP at market exchange rates
 *               (NY.GDP.MKTP.CD) over GDP at purchasing-power parity
 *               (NY.GDP.MKTP.PP.CD), for the same year. That equals the PPP
 *               factor over the exchange rate: what goods cost there next to
 *               the United States (1.0 = US prices; 0.3 = about 70%
 *               cheaper). The bank's ready-made ratio (PA.NUS.PPPC.RF) and
 *               PPP factor series no longer answer for most countries.
 *  homicides  — intentional homicides per 100,000 people (VC.IHR.PSRC.P5),
 *               the one crime measure recorded comparably across nations
 *  plus income per person (GNI per capita, PPP) and inflation for context.
 */
export async function living() {
  const rows = await wbTable({
    gdpUsd: "NY.GDP.MKTP.CD",
    gdpPpp: "NY.GDP.MKTP.PP.CD",
    homicides: "VC.IHR.PSRC.P5",
    incomePpp: "NY.GNP.PCAP.PP.CD",
    inflation: "FP.CPI.TOTL.ZG",
    population: "SP.POP.TOTL",
  });
  return rows.map(({ gdpUsd, gdpPpp, gdpUsdYear, gdpPppYear, ...r }) => {
    const ok = typeof gdpUsd === "number" && typeof gdpPpp === "number" && gdpPpp > 0 && gdpUsdYear === gdpPppYear;
    return { ...r, priceLevel: ok ? (gdpUsd as number) / (gdpPpp as number) : null, priceLevelYear: ok ? gdpPppYear : null };
  });
}

/* ========================================================= livestreams */

const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export interface LiveStream {
  handle: string;
  id: string;
  title: string;
  viewers: number | null;
  since: string | null;
}

/**
 * Is this channel broadcasting right now? Its own /live page answers: when
 * a stream is on air YouTube serves that stream's watch page, which says
 * "isLiveNow":true; otherwise it serves the channel page. No key, no API.
 */
async function onAir(handle: string): Promise<LiveStream | null> {
  const res = await fetch(`https://www.youtube.com/@${encodeURIComponent(handle)}/live`, {
    headers: { "user-agent": BROWSER, "accept-language": "en-US,en;q=0.8", accept: "text/html", cookie: "SOCS=CAI" },
    signal: AbortSignal.timeout(8000),
    redirect: "follow",
  });
  if (!res.ok) return null;
  return readLive(handle, await res.text());
}

const unjson = (raw: string) => {
  try {
    return JSON.parse(`"${raw}"`) as string;
  } catch {
    return raw;
  }
};

/**
 * Read a watch page for the stream it is showing, if that stream is live.
 * YouTube serves two shapes: the classic one (the stream's canonical link and
 * "isLiveNow":true) and the newer one, where the primary video's view counter
 * says "isLive":true and its entity key carries the video id.
 */
export function readLive(handle: string, html: string): LiveStream | null {
  for (let at = html.indexOf('"videoViewCountRenderer"'); at > -1; at = html.indexOf('"videoViewCountRenderer"', at + 24)) {
    const tail = html.slice(at, at + 1500);
    if (!/^"videoViewCountRenderer":\{"viewCount":\{[^}]*\}[^]{0,400}?"isLive":true/.test(tail)) continue;
    const key = tail.match(/"entityKey":"([A-Za-z0-9_%=-]+)"/)?.[1];
    let id: string | undefined;
    if (key) {
      try {
        const b64 = decodeURIComponent(key).replace(/-/g, "+").replace(/_/g, "/");
        id = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)).match(/[A-Za-z0-9_-]{11}/)?.[0];
      } catch {
        id = undefined;
      }
    }
    if (!id) continue;
    // the stream's title is the last title run before its view counter
    const head = html.slice(Math.max(0, at - 4000), at);
    const titles = [...head.matchAll(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g)];
    const title = unjson(titles.at(-1)?.[1] ?? "");
    const viewers = Number(tail.match(/"originalViewCount":"(\d+)"/)?.[1] ?? NaN);
    return { handle, id, title: title.replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, ""), viewers: Number.isFinite(viewers) ? viewers : null, since: null };
  }
  if (!/"isLiveNow":true/.test(html)) return null;
  const id = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})"/)?.[1];
  if (!id) return null;
  const title = decode(html.match(/<meta name="title" content="([^"]*)"/)?.[1] ?? html.match(/<title>([^<]*)<\/title>/)?.[1]?.replace(/ - YouTube$/, "") ?? "");
  const viewers = Number(html.match(/"originalViewCount":"(\d+)"/)?.[1] ?? html.match(/"concurrentViewers":"(\d+)"/)?.[1] ?? NaN);
  const since = html.match(/"startTimestamp":"([^"]+)"/)?.[1] ?? null;
  return { handle, id, title, viewers: Number.isFinite(viewers) ? viewers : null, since: since && Number.isFinite(Date.parse(since)) ? new Date(since).toISOString() : null };
}

/**
 * Every catalogued newsroom that is on air now. Twenty channels are read at a
 * time, and the whole sweep stops at 22 seconds so the function always
 * answers inside its limit; `checked` says how many were actually read.
 */
export async function streams() {
  const out: LiveStream[] = [];
  const deadline = Date.now() + 22_000;
  let next = 0;
  let checked = 0;
  const worker = async () => {
    while (next < CHANNELS.length && Date.now() < deadline) {
      const ch = CHANNELS[next++]!;
      const live = await onAir(ch.handle).catch(() => null);
      checked++;
      if (live) out.push(live);
    }
  };
  await Promise.all(Array.from({ length: 20 }, worker));
  const order = new Map(CHANNELS.map((c, i) => [c.handle, i]));
  out.sort((a, b) => (order.get(a.handle) ?? 0) - (order.get(b.handle) ?? 0));
  return { live: out, checked, total: CHANNELS.length };
}

/** A stream's preview frame, fetched here so a reader's browser never contacts YouTube until they press play. */
export async function thumb(id: string): Promise<ArrayBuffer> {
  const res = await get(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`, "image/jpeg,image/*");
  return res.arrayBuffer();
}
