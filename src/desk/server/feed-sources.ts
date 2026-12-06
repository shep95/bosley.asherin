import { OUTLETS } from "../outlets";
import { homeOf, keywords, named, overlap } from "../sides";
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

import { dayKey, remember } from "../../lib/server/history";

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
export const WIRES: Record<string, [string, string, string?][]> = {
  // the world wire: newsrooms from every inhabited continent, no region more than its share
  world: [
    ["Premium Times", "https://www.premiumtimesng.com/feed", "Africa"],
    ["Daily Maverick", "https://www.dailymaverick.co.za/dmrss/", "Africa"],
    ["Capital FM", "https://www.capitalfm.co.ke/news/feed/", "Africa"],
    ["MyJoyOnline", "https://www.myjoyonline.com/feed/", "Africa"],
    ["Buenos Aires Times", "https://www.batimes.com.ar/feed", "Americas"],
    ["Mexico News Daily", "https://mexiconewsdaily.com/feed/", "Americas"],
    ["NPR", "https://feeds.npr.org/1004/rss.xml", "Americas"],
    ["CBC News", "https://www.cbc.ca/webfeed/rss/rss-world", "Americas"],
    ["The Hindu", "https://www.thehindu.com/news/international/feeder/default.rss", "Asia"],
    ["South China Morning Post", "https://www.scmp.com/rss/91/feed", "Asia"],
    ["The Japan Times", "https://www.japantimes.co.jp/feed/", "Asia"],
    ["CNA", "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml", "Asia"],
    ["BBC News", "https://feeds.bbci.co.uk/news/world/rss.xml", "Europe"],
    ["DW", "https://rss.dw.com/rdf/rss-en-world", "Europe"],
    ["France 24", "https://www.france24.com/en/rss", "Europe"],
    ["TASS", "https://tass.com/rss/v2.xml", "Europe"],
    ["Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml", "Middle East"],
    ["The National", "https://www.thenationalnews.com/arc/outboundfeeds/rss/?outputType=xml", "Middle East"],
    ["Tehran Times", "https://www.tehrantimes.com/rss", "Middle East"],
    ["The Jerusalem Post", "https://www.jpost.com/rss/rssfeedsfrontpage.aspx", "Middle East"],
    ["ABC Australia", "https://www.abc.net.au/news/feed/51120/rss.xml", "Oceania"],
    ["RNZ", "https://www.rnz.co.nz/rss/world.xml", "Oceania"],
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
    ["Rest of World", "https://restofworld.org/feed/latest/"],
    ["IEEE Spectrum", "https://spectrum.ieee.org/feeds/feed.rss"],
    ["Wired", "https://www.wired.com/feed/rss"],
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

const OFF_TOPIC: Record<string, RegExp> = {
  business: /\b(parent(?:ing|s)?|kids?|children|toddler|recipe|cook(?:ing)?|diet|sleep|wellness|workout|fitness|dating|wedding|celebrit(?:y|ies)|horoscope|vacation tips|travel tips|skincare|gift guide|best .{0,25} to buy|deals? of the day|sale on)\b/i,
};

export async function wire(name: string): Promise<{ items: NewsItem[]; via: string }> {
  const feeds = WIRES[name];
  if (!feeds) throw new Error("unknown wire");
  const results = await Promise.allSettled(feeds.map(([pub, url]) => readFeed(url, pub)));
  const ok = feeds.filter((_, i) => results[i].status === "fulfilled").map(([p]) => p);
  // the freshest few from each newsroom, so a prolific feed cannot flood the wire
  const per = feeds.some((f) => f[2]) ? 5 : 10;
  const lists = results.map((r) => (r.status === "fulfilled" ? [...r.value].sort((a, b) => (b.published ?? "").localeCompare(a.published ?? "")).slice(0, per) : []));
  const seen = new Set<string>();
  const fresh = (list: NewsItem[]) =>
    list.filter((i) => {
      const k = i.title.toLowerCase().slice(0, 80);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  let items: NewsItem[];
  if (feeds.some((f) => f[2])) {
    // a wire with regions deals them in turn: one story from each part of the world, newest
    // first within each, so no continent leads the page by publishing the most
    const byRegion = new Map<string, NewsItem[]>();
    feeds.forEach((f, i) => byRegion.set(f[2] ?? "World", [...(byRegion.get(f[2] ?? "World") ?? []), ...lists[i]!]));
    const hands = [...byRegion.values()].map((l) => fresh(l).sort((a, b) => (b.published ?? "").localeCompare(a.published ?? "")));
    items = [];
    for (let k = 0; items.length < 110 && hands.some((h) => h[k]); k++) for (const h of hands) if (h[k]) items.push(h[k]!);
  } else {
    // newsrooms take turns too: the newest from each, then the next from each, so the
    // busiest publisher cannot hold the top of the list (it once was 8 of the first 10)
    const hands = lists.map((l) => fresh(l));
    items = [];
    for (let k = 0; items.length < 50 && hands.some((h) => h[k]); k++) {
      const round = hands.map((h) => h[k]).filter((x): x is NewsItem => !!x).sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""));
      items.push(...round);
    }
    items = items.slice(0, 50);
  }
  // a category wire keeps to its category: general feeds (CNBC's, the Guardian's) also carry
  // parenting, travel and wellness pieces, which do not belong under "Money"
  if (OFF_TOPIC[name]) items = items.filter((i) => !OFF_TOPIC[name]!.test(i.title));
  if (!items.length) throw new Error("no feed answered");
  const regions = new Set(feeds.map((f) => f[2]).filter(Boolean)).size;
  return { items, via: regions ? `${ok.length} newsrooms across ${regions} regions of the world, dealt in turn` : ok.join(" · ") };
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
export async function wireSearch(q: string, sourceCountry: string): Promise<{ items: NewsItem[]; via: string }> {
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
      // the query is an OR of its phrases and words: any one of them is a match
      if ((phrases.length || words.length) && !phrases.some((p) => t.includes(p)) && !words.some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t))) return false;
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

type WbSeries = Map<string, { v: number; y: string }>;

/**
 * The last good read of each indicator. World Bank figures change about once
 * a year, so a series read in the last day is kept, and an older one is still
 * served when a fresh read fails (it is far better than an empty column).
 */
const seriesCache = new Map<string, { at: number; map: WbSeries }>();
const SERIES_FRESH = 86_400_000;
const SERIES_KEEP = 30 * 86_400_000;

async function wbFetch(code: string): Promise<WbSeries> {
  const [, rows] = await getJson<[unknown, WbRow[] | null]>(
    `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&mrnev=1&per_page=20000`,
  );
  const out: WbSeries = new Map();
  for (const r of rows ?? []) if (r.value != null && r.countryiso3code) out.set(r.countryiso3code, { v: r.value, y: r.date });
  // a series with no country at all is a failed read, not a fact about the world
  if (out.size === 0) throw new Error(`api.worldbank.org ${code} came back empty`);
  return out;
}

/** One indicator for every country: cached, retried once, never silently empty. */
export async function wbIndicator(code: string, fetchSeries: (code: string) => Promise<WbSeries> = wbFetch): Promise<WbSeries> {
  const hit = seriesCache.get(code);
  if (hit && Date.now() - hit.at < SERIES_FRESH) return hit.map;
  for (let attempt = 0; ; attempt++) {
    try {
      const map = await fetchSeries(code);
      seriesCache.set(code, { at: Date.now(), map });
      return map;
    } catch (e) {
      if (attempt >= 1) {
        if (hit && Date.now() - hit.at < SERIES_KEEP) return hit.map;
        throw e;
      }
      await new Promise((r) => setTimeout(r, 700));
    }
  }
}

/** Run `jobs` with at most `limit` in flight: the World Bank refuses bursts. */
async function pooled<T>(jobs: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const out = new Array<T>(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      out[i] = await jobs[i]!();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, worker));
  return out;
}

/** Test hook: forget every cached World Bank series. */
export const resetWbCache = () => seriesCache.clear();

async function wbTable(indicators: Record<string, string>) {
  const keys = Object.keys(indicators);
  // a column that cannot be read fails the whole table, so the relay keeps
  // serving the last good table instead of caching one with an empty column
  const [countries, maps] = await Promise.all([
    wbCountries(),
    pooled(keys.map((k) => () => wbIndicator(indicators[k]!)), 2),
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
 * Which countries the world is talking about right now: the freshest
 * headlines from newsrooms on every continent (an equal number from each),
 * counted once for each country they name. A count of headlines, not a judgement of importance.
 */
export async function pulseCounts() {
  // the world wire only: the same few stories from every newsroom on it, so each part of the
  // world has an equal voice in the count
  const lists = await Promise.allSettled([wire("world")]);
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

/* =============================================================== stories */

export interface Story {
  /** the headline most of the others share words with */
  title: string;
  /** countries the coverage names, most named first */
  about: string[];
  /** one telling per newsroom, newest first */
  tellings: { title: string; url: string; source: string; published: string | null; iso2: string | null; region: string | null }[];
  regions: number;
  /** hours from the first newsroom's telling to the latest */
  spreadHours: number | null;
  /** 0 = every newsroom used the same words, 1 = no two shared a word */
  divergence: number | null;
  /** the same kind of figure given differently by different newsrooms ("12 killed" against "30 killed") */
  claims: { what: string; values: number[] }[];
}

/**
 * Groups headlines that report one event. Pure, so it can be tested: two
 * headlines join when they share three meaning words, or two plus a named
 * country, and a group is kept only when three newsrooms carry it.
 */
export function cluster(items: (NewsItem & { region?: string | null })[], minNewsrooms = 3): Story[] {
  // a country's own name is counted as the country, not again as a shared word
  const isPlace = new Map<string, boolean>();
  const place = (w: string) => isPlace.get(w) ?? (isPlace.set(w, named(w).length > 0 || named(`${w}s`).length > 0), isPlace.get(w)!);
  const rows = items.map((i) => {
    const words = [...keywords(i.title)].filter((w) => !place(w));
    // adjacent meaning words, in headline order
    const order = i.title.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => words.includes(w));
    const pairs = new Set(order.slice(1).map((w, k) => `${order[k]} ${w}`));
    return { i, words: new Set(words), pairs, named: new Set(named(i.title)) };
  });
  // rare words tell stories apart; a word in a tenth of all headlines tells nothing
  const seenIn = new Map<string, number>();
  for (const r of rows) for (const w of r.words) seenIn.set(w, (seenIn.get(w) ?? 0) + 1);
  const common = new Set([...seenIn].filter(([, n]) => n > Math.max(8, rows.length / 10)).map(([w]) => w));
  const groups: { rows: typeof rows; words: Map<string, number>; pairs: Set<string> }[] = [];
  for (const r of rows) {
    let best: (typeof groups)[number] | null = null;
    let bestScore = 0;
    for (const g of groups) {
      let shared = 0;
      // against the words at least a third of the group uses, so a group cannot drift
      for (const w of r.words) if (!common.has(w) && (g.words.get(w) ?? 0) * 3 >= g.rows.length) shared++;
      const sameCountry = g.rows.some((x) => [...x.named].some((c) => r.named.has(c)));
      // two words side by side in both headlines ("interest rates", "peace talks") count double
      for (const b of r.pairs) if (g.pairs.has(b)) shared++;
      // the same event is reported within a day: a headline far in time from the group is another story
      const t = r.i.published ? Date.parse(r.i.published) : null;
      const near = t == null || g.rows.every((x) => !x.i.published || Math.abs(Date.parse(x.i.published) - t) <= 18 * 3_600_000);
      if (near && (shared >= 3 || (shared >= 2 && sameCountry)) && shared > bestScore) {
        best = g;
        bestScore = shared;
      }
    }
    if (best) {
      best.rows.push(r);
      for (const w of r.words) best.words.set(w, (best.words.get(w) ?? 0) + 1);
      for (const b of r.pairs) best.pairs.add(b);
    } else groups.push({ rows: [r], words: new Map([...r.words].map((w) => [w, 1])), pairs: new Set(r.pairs) });
  }
  return groups
    .map((g) => {
      // one telling per newsroom: its newest
      const per = new Map<string, (typeof rows)[number]>();
      for (const r of [...g.rows].sort((a, b) => (b.i.published ?? "").localeCompare(a.i.published ?? ""))) if (!per.has(r.i.source)) per.set(r.i.source, r);
      const kept = [...per.values()];
      const lead = kept.reduce((a, b) => {
        const score = (r: typeof a) => [...r.words].reduce((n, w) => n + (g.words.get(w) ?? 0), 0) / Math.sqrt(Math.max(1, r.words.size));
        return score(b) > score(a) ? b : a;
      });
      const counts = new Map<string, number>();
      for (const r of kept) for (const c of r.named) counts.set(c, (counts.get(c) ?? 0) + 1);
      const tellings = kept.map((r) => ({ title: r.i.title, url: r.i.url, source: r.i.source, published: r.i.published, iso2: homeOf(r.i.source), region: r.i.region ?? null }));
      // how fast it spread: hours from the first newsroom to the latest in the group
      const times = kept.map((r) => (r.i.published ? Date.parse(r.i.published) : NaN)).filter(Number.isFinite);
      const spreadHours = times.length > 1 ? Math.round(((Math.max(...times) - Math.min(...times)) / 3_600_000) * 10) / 10 : null;
      // how differently it is framed: 1 − the mean share of words each pair of headlines has in common
      let sum = 0, pairsN = 0;
      for (let a = 0; a < kept.length; a++)
        for (let b = a + 1; b < kept.length; b++) {
          const A = kept[a]!.words, B = kept[b]!.words;
          const inter = [...A].filter((w) => B.has(w)).length;
          const union = new Set([...A, ...B]).size;
          if (union) { sum += inter / union; pairsN++; }
        }
      const divergence = pairsN ? Math.round((1 - sum / pairsN) * 100) / 100 : null;
      const claims = divergingClaims(kept.map((r) => r.i.title));
      return { title: lead.i.title, about: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c]) => c), tellings, regions: new Set(tellings.map((t) => t.region).filter(Boolean)).size, spreadHours, divergence, claims };
    })
    .filter((s) => s.tellings.length >= minNewsrooms)
    .sort((a, b) => b.regions - a.regions || b.tellings.length - a.tellings.length)
    .slice(0, 12);
}

const COUNTED = /(\d{1,3}(?:,\d{3})+|\d+)\s+(?:(?:more|people|civilians|soldiers|children|others)\s+)?(killed|dead|deaths|died|injured|wounded|missing|arrested|detained|displaced|hostages)/gi;
const TOLL = /(death toll|toll)\s+(?:rises|climbs|reaches|jumps|hits)?\s*(?:to|of|at)?\s*(\d{1,3}(?:,\d{3})+|\d+)/gi;
const KILLS = /\b(kills|killing|killed|leaves)\s+(?:at least\s+|more than\s+|nearly\s+|about\s+)?(\d{1,3}(?:,\d{3})+|\d+)(?!\s*(?:%|percent|years|km|miles))/gi;
const KIND: Record<string, string> = { kills: "dead", killing: "dead", leaves: "dead", killed: "dead", dead: "dead", deaths: "dead", died: "dead", toll: "dead", "death toll": "dead", injured: "injured", wounded: "injured", missing: "missing", arrested: "arrested", detained: "arrested", displaced: "displaced", hostages: "hostages" };

/**
 * Figures that do not agree: for each kind of count (dead, injured,
 * missing…), the distinct numbers the headlines give. Shown only when two
 * differ by more than a tenth: the reader sees the claims, not a verdict.
 */
export function divergingClaims(titles: string[]): { what: string; values: number[] }[] {
  const by = new Map<string, Set<number>>();
  const add = (kind: string, raw: string) => {
    const v = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(v) || v <= 0 || v > 10_000_000) return;
    const k = KIND[kind.toLowerCase()] ?? kind.toLowerCase();
    by.set(k, (by.get(k) ?? new Set()).add(v));
  };
  for (const t of titles) {
    for (const m of t.matchAll(COUNTED)) add(m[2]!, m[1]!);
    for (const m of t.matchAll(TOLL)) add(m[1]!, m[2]!);
    // "leaves 12 dead and 40 injured" names its kind after the number: let COUNTED read those
    for (const m of t.matchAll(KILLS)) if (m[1]!.toLowerCase() !== "leaves") add(m[1]!, m[2]!);
  }
  return [...by]
    .map(([what, set]) => ({ what, values: [...set].sort((a, b) => a - b) }))
    .filter((c) => c.values.length > 1 && c.values.at(-1)! > c.values[0]! * 1.1);
}

/** One event, every newsroom's telling: the world wire's last day and a half, grouped by event. */
export async function stories() {
  const feeds = WIRES.world!;
  const results = await Promise.allSettled(feeds.map(([pub, url]) => readFeed(url, pub)));
  const pool = results.flatMap((r, k) =>
    r.status === "fulfilled"
      ? [...r.value]
          .sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""))
          .slice(0, 30)
          .filter((i) => !i.published || Date.now() - Date.parse(i.published) < 36 * 3_600_000)
          .map((i) => ({ ...strip(i), region: feeds[k]![2] ?? null }))
      : [],
  );
  if (!pool.length) throw new Error("no feed answered");
  const result = { stories: cluster(pool), read: pool.length, newsrooms: new Set(pool.map((i) => i.source)).size };
  // the day's clusters are kept (titles, sizes and scores only) for weekly recaps and "since your last visit"
  await remember("stories", dayKey(), result.stories.map((s) => ({ title: s.title, about: s.about, newsrooms: s.tellings.length, regions: s.regions, divergence: s.divergence })), 60 * 60_000);
  return result;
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
/** The shape of an answer: keys and one sample value each, so a parser can be written against it. */
function skeleton(v: unknown, depth: number): unknown {
  if (Array.isArray(v)) return v.length ? [skeleton(v[0], depth + 1), `×${v.length}`] : [];
  if (v && typeof v === "object") {
    if (depth > 5) return "{…}";
    return Object.fromEntries(Object.entries(v).slice(0, 40).map(([k, x]) => [k, skeleton(x, depth + 1)]));
  }
  return typeof v === "string" ? v.slice(0, 60) : v;
}

export async function probe() {
  const J = { accept: "application/json" };
  const targets: [string, string, Record<string, string>?][] = [
    ["urlscan", "https://urlscan.io/api/v1/search/?q=page.domain:gov.uk&size=1", J],
    ["ripestat", "https://stat.ripe.net/data/asn-neighbours/data.json?resource=AS13335", J],
  ];
  const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
  return Promise.all(
    targets.map(async ([id, url, headers]) => {
      try {
        const res = await fetch(url, { headers: { "user-agent": BROWSER_UA, accept: "*/*", ...headers }, signal: AbortSignal.timeout(12000) });
        const text = (res.headers.get("content-type") ?? "").match(/sheet|excel|octet|gzip/) ? "[binary]" : (await res.text()).slice(0, 20_000);
        let shape: unknown = null;
        try { shape = skeleton(JSON.parse(text), 0); } catch { /* not json */ }
        return { id, status: res.status, bytes: text.length, shape: id.startsWith("raw") ? text.replace(/\s+/g, " ").slice(0, 1700) : shape ?? text.slice(0, 300) };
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
 *               the United States; the desk then divides by the world's
 *               middle country, so 1.0 is the median nation, not any one
 *               country (0.5 = half the median's prices). The bank's ready-made ratio (PA.NUS.PPPC.RF) and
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
  const raw = rows.map(({ gdpUsd, gdpPpp, gdpUsdYear, gdpPppYear, ...r }) => {
    const ok = typeof gdpUsd === "number" && typeof gdpPpp === "number" && gdpPpp > 0 && gdpUsdYear === gdpPppYear;
    return { ...r, priceLevel: ok ? (gdpUsd as number) / (gdpPpp as number) : null, priceLevelYear: ok ? gdpPppYear : null };
  });
  // measured against the middle country of the world, not against any one nation
  const sorted = raw.map((r) => r.priceLevel).filter((v): v is number => v != null).sort((a, b) => a - b);
  const mid = sorted.length ? (sorted[Math.floor((sorted.length - 1) / 2)]! + sorted[Math.ceil((sorted.length - 1) / 2)]!) / 2 : 1;
  return raw.map((r) => ({ ...r, priceLevel: r.priceLevel == null ? null : r.priceLevel / mid }));
}

/* ========================================================= livestreams */

const ORIGIN = "https://bosley.asherin.com";

export interface LiveStream {
  id: string;
  /** which of the channel's addresses answered */
  u: number;
}

/**
 * Is this broadcaster's own stream answering, and may a page on another site
 * play it? Both must hold: the address returns an HLS playlist, and the
 * broadcaster's server allows cross-site reads (without that a browser
 * cannot fetch the video from our page). Exported for the tests.
 */
export function playable(status: number, allowOrigin: string | null, body: string): boolean {
  return status === 200 && /^\uFEFF?#EXTM3U/.test(body.trimStart()) && (allowOrigin === "*" || allowOrigin === ORIGIN);
}

async function answers(url: string): Promise<boolean> {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*", origin: ORIGIN }, signal: AbortSignal.timeout(6000), redirect: "follow" });
  const text = res.ok ? (await res.text()).slice(0, 400) : "";
  return playable(res.status, res.headers.get("access-control-allow-origin"), text);
}

/**
 * Every catalogued broadcaster whose own stream is answering now. Twenty are
 * asked at a time, and the whole sweep stops at 22 seconds so the function
 * always answers inside its limit; `checked` says how many were actually read.
 */
export async function streams() {
  const out: LiveStream[] = [];
  const deadline = Date.now() + 22_000;
  let next = 0;
  let checked = 0;
  const worker = async () => {
    while (next < CHANNELS.length && Date.now() < deadline) {
      const ch = CHANNELS[next++]!;
      for (let u = 0; u < ch.urls.length; u++) {
        if (await answers(ch.urls[u]!).catch(() => false)) {
          out.push({ id: ch.id, u });
          break;
        }
      }
      checked++;
    }
  };
  await Promise.all(Array.from({ length: 20 }, worker));
  const order = new Map(CHANNELS.map((c, i) => [c.id, i]));
  out.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return { live: out, checked, total: CHANNELS.length };
}

/* ============================================================== hazards */

interface QuakeFeature { id: string; properties: { mag: number; place: string; time: number; url: string; tsunami: number; alert: string | null; felt: number | null; sig: number }; geometry: { coordinates: [number, number, number] } }

/**
 * The earth this week, from the U.S. Geological Survey's own public feeds:
 * every significant earthquake of the last seven days, and how many of
 * magnitude 4.5 or more there were in the last day. No key.
 */
export async function quakes() {
  const [sig, day] = await Promise.all([
    getJson<{ features: QuakeFeature[] }>("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_week.geojson"),
    getJson<{ features: QuakeFeature[] }>("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson").catch(() => ({ features: [] as QuakeFeature[] })),
  ]);
  const shape = (f: QuakeFeature) => ({
    id: f.id,
    mag: f.properties.mag,
    place: f.properties.place,
    time: new Date(f.properties.time).toISOString(),
    url: f.properties.url,
    tsunami: f.properties.tsunami === 1,
    alert: f.properties.alert,
    felt: f.properties.felt,
    lon: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
    depthKm: f.geometry.coordinates[2],
  });
  return {
    significant: sig.features.map(shape).sort((a, b) => b.time.localeCompare(a.time)),
    strongToday: day.features.length,
    strongest: day.features.map(shape).sort((a, b) => b.mag - a.mag)[0] ?? null,
    source: "U.S. Geological Survey, earthquake.usgs.gov",
  };
}
