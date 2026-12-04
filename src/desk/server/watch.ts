import { govSuffix } from "../gov";

/**
 * Two watches, both from public records with no key.
 *
 * Whale wallets: a named list of very large Bitcoin and Ether wallets. Every
 * figure is read live from public nodes (Blockstream's and mempool.space's
 * Bitcoin explorers, a public Ethereum node): what the wallet holds, how
 * much it has ever received, how many times it has ever sent. The list is
 * kept by hand because the two public rankings of the richest addresses
 * refuse requests from a server; the balances are never taken from the list.
 *
 * Government sites: for a nation's government domain ending, the sites and
 * pages public scans (urlscan.io) have seen in the last thirty days, and for
 * any one site, the pages its own sitemap says changed most recently.
 */
const UA = "BosleyGlobalDesk/2.0 (+https://bosley.asherin.com)";
const j = async <T>(url: string, init: RequestInit = {}, ms = 10_000): Promise<T> => {
  const res = await fetch(url, { ...init, headers: { "user-agent": UA, accept: "application/json", ...(init.headers ?? {}) }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} ${res.status}`);
  return (await res.json()) as T;
};

/* ------------------------------------------------------------------ whales */

/** who: what the public record calls the wallet; null = no one has claimed or identified it. */
const BTC: [string, string | null, string][] = [
  ["1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", "Genesis block reward (Satoshi Nakamoto)", "the first Bitcoin ever mined; it cannot be spent"],
  ["1FeexV6bAHb8ybZjqQMjJrcCrHGW9sb6uF", "Mt. Gox theft, 2011", "coins taken from the exchange in March 2011 and not moved since"],
  ["12ib7dApVFvg82TXKycWBNpN8kFyiAN1dr", null, "funded in 2010"],
  ["12tkqA9xSoowkzoERHMWNKsTey55YEBqkv", null, "funded in 2010"],
  ["1LdRcdxfbSnmCYYNdeYpUnztiYzVfBEQeC", null, "funded in 2014"],
  ["1AC4fMwgY8j9onSbXEWeH6Zan8QGMSdmtA", null, "funded in 2014"],
  ["1PeizMg76Cf96nUQrYg8xuoZWLQozU5zGW", null, "an early wallet"],
  ["1F34duy2eeMz5mSrvFepVzy7Y1rBsnAyWC", null, "an early wallet"],
  ["1P5ZEDWTKTFGxQjZphgWPQUpe554WKDfHQ", null, "one of the largest unnamed wallets"],
  ["bc1qazcm763858nkj2dj986etajv6wquslv8uxwczt", "US government (Bitfinex hack seizure)", "coins recovered in 2022"],
  ["34xp4vRoCGJym3xR7yCVPFHoCNxv4Twseo", "Binance cold wallet", "exchange reserve"],
  ["3M219KR5vEneNb47ewrPfWyb5jQ2DjxRP6", "Binance cold wallet", "exchange reserve"],
  ["3LYJfcfHPXYJreMsASk2jkn69LWEYKzexb", "Binance (BTCB reserve)", "backs a token on another chain"],
  ["bc1qgdjqv0av3q56jvd82tkdjpy7gdp9ut8tlqmgrpmv24sq90ecnvqqjwvw97", "Bitfinex cold wallet", "exchange reserve"],
];
const ETH: [string, string | null, string][] = [
  ["0x00000000219ab540356cBB839Cbe05303d7705Fa", "Beacon deposit contract", "Ether staked to secure the network; it only leaves through the staking protocol"],
  ["0xBE0eB53F46cd790Cd13851d5EFf43D12404d33E8", "Binance cold wallet", "exchange reserve"],
  ["0xF977814e90dA44bFA03b6295A0616a897441aceC", "Binance wallet", "exchange reserve"],
  ["0xDA9dfA130Df4dE4673b89022EE50ff26f6EA73Cf", "Kraken cold wallet", "exchange reserve"],
  ["0x40B38765696e3d5d8d9d834D8AaD4bB6e418E489", "Robinhood", "customer holdings"],
  ["0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe", "Ethereum Foundation", "the foundation's treasury"],
  ["0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", "Vitalik Buterin (vitalik.eth)", "the co-founder's public wallet"],
];

export interface Whale {
  chain: "BTC" | "ETH";
  address: string;
  who: string | null;
  note: string;
  /** coins held now */
  balance: number;
  usd: number;
  /** coins ever received (Bitcoin only) */
  received: number | null;
  /** share of everything ever received that is still there (Bitcoin only) */
  kept: number | null;
  /** how many times the wallet has ever sent coins out */
  sends: number;
  /** a send from this wallet is waiting to confirm right now */
  moving: boolean;
  habit: "never sent" | "rarely sends" | "sends often";
  explorer: string;
}

interface AddrStats { funded_txo_sum: number; spent_txo_sum: number; spent_txo_count: number; tx_count: number }
const habitOf = (sends: number, kept: number | null): Whale["habit"] => (sends === 0 ? "never sent" : sends <= 12 || (kept != null && kept >= 0.95) ? "rarely sends" : "sends often");

async function btcWallet(a: string, who: string | null, note: string, price: number): Promise<Whale | null> {
  const path = `/api/address/${a}`;
  const s = await j<{ chain_stats: AddrStats; mempool_stats: AddrStats }>(`https://blockstream.info${path}`).catch(() => j<{ chain_stats: AddrStats; mempool_stats: AddrStats }>(`https://mempool.space${path}`)).catch(() => null);
  if (!s) return null;
  const balance = (s.chain_stats.funded_txo_sum - s.chain_stats.spent_txo_sum) / 1e8;
  const received = s.chain_stats.funded_txo_sum / 1e8;
  const kept = received > 0 ? balance / received : null;
  return { chain: "BTC", address: a, who, note, balance, usd: balance * price, received, kept, sends: s.chain_stats.spent_txo_count, moving: s.mempool_stats.spent_txo_count > 0, habit: habitOf(s.chain_stats.spent_txo_count, kept), explorer: `https://mempool.space/address/${a}` };
}

const ETH_RPC = ["https://ethereum-rpc.publicnode.com", "https://cloudflare-eth.com"];
async function rpc(method: string, params: unknown[]): Promise<string> {
  let last: unknown;
  for (const url of ETH_RPC) {
    try {
      const r = await j<{ result?: string; error?: { message: string } }>(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }, 8000);
      if (r.result) return r.result;
      last = new Error(r.error?.message ?? "rpc");
    } catch (e) { last = e; }
  }
  throw last;
}
async function ethWallet(a: string, who: string | null, note: string, price: number): Promise<Whale | null> {
  try {
    const [bal, nonce, code] = await Promise.all([rpc("eth_getBalance", [a, "latest"]), rpc("eth_getTransactionCount", [a, "latest"]), rpc("eth_getCode", [a, "latest"])]);
    const balance = Number(BigInt(bal) / 10n ** 12n) / 1e6;
    // a contract does not sign transactions, so its count says nothing about sending
    const contract = code !== "0x" && !code.startsWith("0xef0100"); // 0xef0100… is a person's wallet that delegates, not a contract
    const sends = contract ? 0 : Number(BigInt(nonce));
    return { chain: "ETH", address: a, who, note: contract ? `${note} (a contract, so it has no send count)` : note, balance, usd: balance * price, received: null, kept: null, sends, moving: false, habit: contract ? "never sent" : habitOf(sends, null), explorer: `https://etherscan.io/address/${a}` };
  } catch { return null; }
}

const spot = (pair: string) => j<{ price: string }>(`https://api.exchange.coinbase.com/products/${pair}/ticker`).then((t) => Number(t.price));

export async function whales() {
  const [btc, eth] = await Promise.all([spot("BTC-USD"), spot("ETH-USD")]);
  const rows = (await Promise.all([...BTC.map(([a, w, n]) => btcWallet(a, w, n, btc)), ...ETH.map(([a, w, n]) => ethWallet(a, w, n, eth))])).filter((w): w is Whale => !!w && w.usd >= 1e6); // a wallet that has since been emptied is no longer a whale
  if (rows.length < 5) throw new Error("the public nodes did not answer");
  rows.sort((a, b) => b.usd - a.usd);
  return { wallets: rows, prices: { BTC: btc, ETH: eth }, watched: BTC.length + ETH.length, source: "balances and send counts from Blockstream's and mempool.space's Bitcoin explorers and a public Ethereum node; prices from Coinbase Exchange" };
}

/* --------------------------------------------------------------- gov sites */

interface Scan { task?: { time?: string }; page?: { url?: string; domain?: string; title?: string; server?: string; country?: string; tlsAgeDays?: number; status?: string } }

export async function govSites(iso2: string) {
  const { suffix, assumed } = govSuffix(iso2);
  const r = await j<{ results?: Scan[]; total?: number }>(`https://urlscan.io/api/v1/search/?q=${encodeURIComponent(`page.domain:${suffix}`)}&size=100`, {}, 15_000);
  const hosts = new Map<string, { host: string; title: string; last: string; pages: number; server: string | null; hostedIn: string | null; newCert: boolean }>();
  const pages: { url: string; host: string; title: string; seen: string }[] = [];
  const seen = new Set<string>();
  for (const s of r.results ?? []) {
    const host = (s.page?.domain ?? "").toLowerCase();
    const url = s.page?.url ?? "";
    const time = s.task?.time ?? "";
    if (!host || !/^https?:\/\//.test(url) || !(host === suffix || host.endsWith(`.${suffix}`))) continue;
    const h = hosts.get(host);
    if (!h) hosts.set(host, { host, title: (s.page?.title ?? "").slice(0, 140), last: time, pages: 1, server: s.page?.server?.slice(0, 40) ?? null, hostedIn: s.page?.country ?? null, newCert: typeof s.page?.tlsAgeDays === "number" && s.page.tlsAgeDays <= 7 });
    else h.pages++;
    // a scan records the exact address someone loaded: drop the query and any address carrying a one-off token
    const clean = url.split(/[?#]/)[0]!.slice(0, 300);
    if (/[A-Za-z0-9_-]{24,}/.test(clean.replace(/^https?:\/\/[^/]+/, "").replace(/[a-z]+(?:-[a-z]+)+/gi, ""))) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      pages.push({ url: clean, host, title: (s.page?.title ?? "").slice(0, 160), seen: time });
    }
  }
  return {
    suffix, assumed,
    main: [...hosts.values()].filter((h) => h.host === suffix || h.host === `www.${suffix}`).map((h) => h.host),
    hosts: [...hosts.values()].sort((a, b) => b.last.localeCompare(a.last)),
    pages: pages.slice(0, 60),
    total: r.total ?? hosts.size,
    source: "urlscan.io public scans, last 30 days: sites someone has scanned, not every site that exists",
  };
}

/** url + lastmod pairs out of a sitemap, or the child sitemaps of an index. */
export function parseSitemap(xml: string): { index: { loc: string; lastmod: string | null }[]; urls: { loc: string; lastmod: string | null }[] } {
  const entries = (tag: string) =>
    [...xml.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi"))].map((m) => {
      const loc = m[1]!.match(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/i)?.[1] ?? "";
      const lm = m[1]!.match(/<lastmod>\s*([^<\s]+)/i)?.[1] ?? null;
      return { loc: loc.replace(/&amp;/g, "&"), lastmod: lm && Number.isFinite(Date.parse(lm)) ? new Date(lm).toISOString() : null };
    }).filter((e) => /^https?:\/\//.test(e.loc));
  return { index: entries("sitemap"), urls: entries("url") };
}

export async function govPages(host: string, getText: (url: string) => Promise<string>) {
  const latest = (a: { lastmod: string | null }, b: { lastmod: string | null }) => (b.lastmod ?? "").localeCompare(a.lastmod ?? "");
  let found: ReturnType<typeof parseSitemap> | null = null;
  let from = "";
  for (const path of ["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml"]) {
    const xml = await getText(`https://${host}${path}`).catch(() => "");
    const p = xml ? parseSitemap(xml) : null;
    if (p && (p.index.length || p.urls.length)) { found = p; from = path; break; }
  }
  if (!found) return { host, pages: [], dated: false, from: null, note: "This site publishes no sitemap a reader can fetch, so its changes cannot be listed." };
  let urls = found.urls;
  if (!urls.length) {
    // an index: read the two parts changed most recently
    const bare = host.replace(/^www\./, "");
    const same = (loc: string) => { try { const h = new URL(loc).hostname.toLowerCase(); return h === bare || h.endsWith(`.${bare}`); } catch { return false; } };
    const parts = found.index.filter((s) => !/\.gz$/i.test(s.loc) && same(s.loc)).sort(latest).slice(0, 2);
    const read = await Promise.all(parts.map((s) => getText(s.loc).then(parseSitemap).catch(() => null)));
    urls = read.flatMap((p) => p?.urls ?? []);
  }
  const dated = urls.filter((u) => u.lastmod).sort(latest).slice(0, 60);
  return {
    host, from, dated: dated.length > 0,
    pages: (dated.length ? dated : urls.slice(0, 40)).map((u) => ({ url: u.loc.slice(0, 400), changed: u.lastmod })),
    note: dated.length ? null : urls.length ? "This site's sitemap lists its pages but gives no dates, so these are in the site's own order." : "This site's sitemap could not be read.",
  };
}
