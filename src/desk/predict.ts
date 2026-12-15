/**
 * Prediction markets: the one shape every venue is read into (server and
 * browser share it), and the two rules applied to every market.
 */
export type Venue = "polymarket" | "kalshi" | "manifold";
export const VENUE_NAME: Record<Venue, string> = { polymarket: "Polymarket", kalshi: "Kalshi", manifold: "Manifold" };

export interface Market {
  /** venue prefix and the venue's own id: poly:123, kalshi:KXFED-25DEC-T4.00, mani:abc */
  id: string;
  venue: Venue;
  /** the question, as the venue words it */
  q: string;
  cat: Category;
  /** the chance the crowd puts on Yes, 0–1 (the middle of bid and ask where both exist) */
  yes: number;
  /** what one Yes share costs to buy, and what it fetches to sell, 0–1 */
  ask: number;
  bid: number;
  /** change in the Yes price over the last day, in points of 0–1, where the venue says */
  day: number | null;
  /** traded so far: dollars on Polymarket, contracts (each at most $1) on Kalshi, play money on Manifold */
  vol: number;
  /** Manifold trades play money */
  play: boolean;
  traders: number | null;
  ends: string | null;
  url: string;
  closed?: boolean;
  /** how it resolved, once it has: void when the venue cancelled it and gave stakes back */
  result?: "yes" | "no" | "void" | null;
}

export interface PredictionsData {
  markets: Market[];
  total: number;
  /** small markets the page leaves out unless asked */
  hidden: number;
  cats: Record<string, number>;
  venues: { venue: Venue; ok: boolean; n: number }[];
  all: number;
}

export const CATEGORIES = ["Politics", "World", "Economy", "Crypto", "Sports", "Tech & science", "Culture", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];

const RULES: [Category, RegExp][] = [
  ["Crypto", /\b(bitcoin|btc|ethereum|eth|solana|sol|crypto|xrp|dogecoin|doge|stablecoin|token|memecoin|coinbase|binance|etf flows?|kxbtc|kxeth)\b/i],
  ["Economy", /\b(fed|fomc|interest rates?|rate (?:cut|hike)s?|inflation|cpi|pce|gdp|recession|unemployment|jobs report|payrolls|tariffs?|ecb|boj|bank of (?:japan|england|canada)|treasury|yields?|s&p|nasdaq|dow|stock|shares|ipo|oil|brent|gold|price of|earnings|market cap|kxfed|kxcpi|kxgdp)\b/i],
  ["Sports", /\b(nba|nfl|mlb|nhl|mls|ufc|f1|formula 1|grand prix|premier league|la liga|serie a|bundesliga|champions league|world cup|super bowl|wimbledon|us open|french open|masters|olympics?|playoffs?|finals?|championship|match|vs\.?|beat|cup|tournament|kxnba|kxnfl|kxmlb|kxnhl)\b/i],
  ["Politics", /\b(election|elected|president(?:ial)?|prime minister|senate|congress|house|parliament|governor|mayor|nominee|nomination|primary|vote|referendum|party|cabinet|impeach\w*|approval rating|trump|biden|harris|democrat\w*|republican\w*|labour|tory|conservatives?)\b/i],
  ["World", /\b(war|ceasefire|peace|invasion|invade|nato|un |united nations|sanctions?|ukraine|russia|china|taiwan|israel|gaza|iran|north korea|syria|treaty|summit|coup|strike on|troops)\b/i],
  ["Tech & science", /\b(ai|openai|gpt|chatgpt|anthropic|claude|gemini|google|apple|microsoft|nvidia|meta|tesla|spacex|starship|nasa|launch|rocket|quantum|chip|iphone|model release|agi|climate|temperature|hurricane|earthquake|vaccine|virus|measles)\b/i],
  ["Culture", /\b(oscars?|grammys?|emmys?|golden globes?|movie|film|box office|album|song|billboard|spotify|netflix|tiktok|youtube|celebrity|taylor swift|eurovision|time person of the year|book)\b/i],
];

/** A market's topic, from its own words (venues label topics differently, or not at all). */
export function categoryOf(text: string): Category {
  for (const [cat, re] of RULES) if (re.test(text)) return cat;
  return "Other";
}

/** Questions that bet on someone dying are left out, whichever venue lists them. */
export const isGrim = (q: string) => /\b(die|dies|died|dying|death|deaths|dead|alive|assassinat\w*|killed|be killed|pass(?:es)? away|life expectancy|funeral|fatalit\w*)\b/i.test(q);

/** Points of change, for display: +7 or −4. */
export const points = (d: number | null | undefined) => (d == null || !Number.isFinite(d) || Math.round(d * 100) === 0 ? null : `${d > 0 ? "▲" : "▼"}${Math.abs(Math.round(d * 100))}`);
export const cents = (p: number) => `${Math.round(p * 100)}¢`;
export const chance = (p: number) => `${p < 0.01 && p > 0 ? "<1" : p > 0.99 && p < 1 ? ">99" : Math.round(p * 100)}%`;
/** Traded, said plainly: "$2.4M traded", "18K contracts", "M$120K play money". */
export function traded(m: Pick<Market, "venue" | "vol" | "play" | "traders">) {
  const c = (v: number) => (v >= 1e9 ? `${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}K` : `${Math.round(v)}`);
  if (m.play) return `${m.traders ?? 0} traders · play money`;
  return m.venue === "kalshi" ? `${c(m.vol)} contracts traded` : `$${c(m.vol)} traded`;
}
