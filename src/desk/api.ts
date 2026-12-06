import { useQuery } from "@tanstack/react-query";
import { SOURCES, type Source } from "./sources";

/**
 * Client for /api/feed (see src/pages/api/feed.ts). Every desk reads through
 * this one hook so caching, polling cadence and error handling are uniform.
 * How often each source is asked again is set once, in ./sources.ts. Prices
 * that move every second do not come through here: they stream (./live.ts).
 */
export type { Source } from "./sources";

export const POLL = Object.fromEntries(Object.entries(SOURCES).map(([k, v]) => [k, v.poll * 1000])) as Record<Source, number>;

export interface FeedEnvelope<T> {
  ok: boolean;
  at: string;
  /** the source failed, and this is its last good answer */
  stale?: boolean;
  data: T;
  error?: string;
}

/** The read-times of answers the relay marked stale; LiveBadge looks its `at` up here. */
export const staleAt = new Set<string>();

export async function fetchFeed<T>(src: Source, params: Record<string, string> = {}): Promise<FeedEnvelope<T>> {
  const qs = new URLSearchParams({ src, ...params });
  const res = await fetch(`/api/feed?${qs}`, { headers: { accept: "application/json" } });
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("json")) throw new Error("The live feed is not available on this host.");
  const body = (await res.json()) as FeedEnvelope<T>;
  if (!res.ok || !body.ok) throw new FeedError(body.error || `feed ${res.status}`, res.status);
  return body;
}

/** A failed answer from the relay, with its status: 4xx means "don't ask again", 5xx means "try once more". */
export class FeedError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/*
 * The last good answer for each question is kept on the device for the
 * visit (session storage: gone when the tab closes, never sent anywhere).
 * Coming back to a desk, or reloading, paints from it at once while the
 * fresh answer is fetched behind it. Answers over 200 kB are not kept.
 */
const KEEP = "bosley:feed:";
const MAX_KEPT = 200_000;
/** How old a kept answer may be and still be shown while a fresh one loads. */
const keepFor = (src: Source) => Math.max(SOURCES[src].ttl * 20_000, 600_000);

export function recall<T>(src: Source, key: string): FeedEnvelope<T> | undefined {
  try {
    const raw = sessionStorage.getItem(KEEP + src + key);
    if (!raw) return undefined;
    const kept = JSON.parse(raw) as FeedEnvelope<T>;
    return Date.now() - Date.parse(kept.at) < keepFor(src) ? kept : undefined;
  } catch {
    return undefined;
  }
}
function remember(src: Source, key: string, body: FeedEnvelope<unknown>) {
  try {
    const raw = JSON.stringify(body);
    if (raw.length <= MAX_KEPT) sessionStorage.setItem(KEEP + src + key, raw);
  } catch {
    // storage is full or switched off: forget the oldest half of what was kept and move on
    try {
      const mine = Object.keys(sessionStorage).filter((k) => k.startsWith(KEEP));
      mine.slice(0, Math.ceil(mine.length / 2)).forEach((k) => sessionStorage.removeItem(k));
    } catch { /* no storage at all */ }
  }
}

export function useFeed<T>(src: Source, params: Record<string, string> = {}, enabled = true) {
  const key = JSON.stringify(params);
  const poll = POLL[src];
  return useQuery({
    queryKey: ["feed", src, key],
    queryFn: async () => {
      const body = await fetchFeed<T>(src, params);
      // stale either way: the relay says its source failed, or the answer is older than twice the
      // source's own window (a cache somewhere held it too long): the badge says so in orange
      if (body.stale || Date.now() - Date.parse(body.at) > 2 * SOURCES[src].ttl * 1000 + 60_000) staleAt.add(body.at);
      remember(src, key, body);
      return body;
    },
    enabled,
    // what this device last read for this exact question, shown until the fresh answer lands
    initialData: () => recall<T>(src, key),
    initialDataUpdatedAt: () => {
      const kept = recall<T>(src, key);
      return kept ? Date.parse(kept.at) : undefined;
    },
    refetchInterval: poll || false,
    refetchIntervalInBackground: false,
    staleTime: poll ? poll / 2 : 6 * 3_600_000,
    // an upstream that stumbles gets two more tries, 1.5 s then 4 s apart; a bad request gets none
    retry: (n, e) => n < 2 && !(e instanceof FeedError && e.status >= 400 && e.status < 500) && !/^feed 4\d\d$|unknown|query|country/.test(e instanceof Error ? e.message : ""),
    retryDelay: (n) => (n === 0 ? 1500 : 4000),
  });
}

/* ---------- shapes returned by server/feed-sources.ts ---------- */

export interface NewsItem {
  title: string;
  url: string;
  source: string;
  published: string | null;
  /** when the title shown is the reader's own browser's translation: the headline as published */
  original?: string;
}
export interface NewsData {
  items: NewsItem[];
  via: string;
}

/** First-party wires: each publisher's or institution's own feed. */
export type Wire = "world" | "business" | "tech" | "crypto" | "centralbanks" | "science" | "agencies";

/** A Coinbase Exchange USD market, ranked by 24-hour dollar volume. */
export interface Coin {
  id: string;
  symbol: string;
  name: string;
  rank: number;
  price: number;
  open: number;
  high: number;
  low: number;
  volumeUsd: number;
  stable: boolean;
  h1: number | null;
  h24: number | null;
  d7: number | null;
  spark: number[];
}
export interface CryptoData {
  venue: string;
  totalVolume: number;
  coins: Coin[];
}

export interface ChainData {
  fees: { fastestFee: number; halfHourFee: number; hourFee: number; economyFee: number; minimumFee: number };
  mempool: { count: number; vsize: number; total_fee: number };
  difficulty: {
    progressPercent: number;
    difficultyChange: number;
    remainingBlocks: number;
    estimatedRetargetDate: number;
  } | null;
  hashrate: { current: number; difficulty: number; series: [number, number][] } | null;
  /** BTC issued so far, computed from block height and the halving schedule. */
  supply: number | null;
  eth: { height: number; time: number; txs: number; gasPriceGwei: number | null; baseFeeGwei: number | null; utilization: number } | null;
  blocks: { height: number; id: string; time: number; txs: number; size: number; pool: string | null; fees: number | null; medianFee: number | null }[];
}

export interface DefiData {
  totalTvl: number;
  chains: { name: string; tvl: number; token: string | null }[];
  stablecoins: { name: string; symbol: string; supply: number }[];
  stableSupply: number;
  history: [number, number][];
}

export interface FxData {
  base: string;
  source: string;
  updated: string | null;
  rates: Record<string, number>;
  series: Record<string, [string, number][]>;
}

export interface CountryRow {
  iso3: string;
  iso2: string;
  name: string;
  region: string;
  income: string;
  capital: string;
  [k: string]: string | number | null;
}

export interface BanksData {
  table: CountryRow[];
  policy: { area: string; latest: number; period: string; yearAgo: number; series: number[] }[];
}

export interface WealthData {
  world: { equity: number; equityYear: string | null; liquid: number; liquidYear: string | null; reserves: number; reservesYear: string | null; gdp: number; population: number; source: string };
  table: CountryRow[];
}
