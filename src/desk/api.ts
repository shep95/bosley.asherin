import { useQuery } from "@tanstack/react-query";

/**
 * Client for /api/feed (see api/feed.ts). Every desk reads through this one
 * hook so caching, polling cadence and error handling are uniform. "Live"
 * means polled: markets every minute, the Bitcoin network every 30 s, news
 * every five minutes; the CDN in front of the function absorbs the load.
 */
export type Source = "news" | "outlets" | "counter" | "streams" | "crypto" | "chain" | "defi" | "fx" | "macro" | "tech" | "banks" | "wealth" | "living";

export const POLL: Record<Source, number> = {
  outlets: 2 * 60_000,
  counter: 0,
  streams: 5 * 60_000,
  news: 2 * 60_000,
  crypto: 30_000,
  chain: 10_000,
  defi: 10 * 60_000,
  fx: 15 * 60_000,
  macro: 0,
  tech: 0,
  banks: 0,
  wealth: 0,
  living: 0,
};

export interface FeedEnvelope<T> {
  ok: boolean;
  at: string;
  data: T;
  error?: string;
}

export async function fetchFeed<T>(src: Source, params: Record<string, string> = {}): Promise<FeedEnvelope<T>> {
  const qs = new URLSearchParams({ src, ...params });
  const res = await fetch(`/api/feed?${qs}`, { headers: { accept: "application/json" } });
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("json")) throw new Error("The live feed is not available on this host.");
  const body = (await res.json()) as FeedEnvelope<T>;
  if (!res.ok || !body.ok) throw new Error(body.error || `feed ${res.status}`);
  return body;
}

export function useFeed<T>(src: Source, params: Record<string, string> = {}, enabled = true) {
  const key = JSON.stringify(params);
  return useQuery({
    queryKey: ["feed", src, key],
    queryFn: () => fetchFeed<T>(src, params),
    enabled,
    refetchInterval: POLL[src] || false,
    refetchIntervalInBackground: false,
    staleTime: POLL[src] ? POLL[src] / 2 : 6 * 3_600_000,
    retry: 1,
  });
}

/* ---------- shapes returned by api/_lib/sources.ts ---------- */

export interface NewsItem {
  title: string;
  url: string;
  source: string;
  published: string | null;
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
