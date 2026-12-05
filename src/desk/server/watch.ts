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
export const j = async <T>(url: string, init: RequestInit = {}, ms = 10_000): Promise<T> => {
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
  /** what kind of address this is on its chain */
  kind: string;
  /** deposits ever received (Bitcoin), and transactions the wallet appears in */
  deposits: number | null;
  txs: number | null;
  /** separate unspent deposits the balance is made of (Bitcoin) */
  unspent: number | null;
}

interface AddrStats { funded_txo_sum: number; funded_txo_count: number; spent_txo_sum: number; spent_txo_count: number; tx_count: number }
export const btcKind = (a: string) =>
  a.startsWith("bc1p") ? "Taproot address" : a.startsWith("bc1q") ? (a.length > 50 ? "SegWit script address (shared keys)" : "SegWit address (single key)") : a.startsWith("3") ? "script address (often shared keys)" : "legacy address (single key)";
const habitOf = (sends: number, kept: number | null): Whale["habit"] => (sends === 0 ? "never sent" : sends <= 12 || (kept != null && kept >= 0.95) ? "rarely sends" : "sends often");

async function btcWallet(a: string, who: string | null, note: string, price: number): Promise<Whale | null> {
  const path = `/api/address/${a}`;
  const s = await j<{ chain_stats: AddrStats; mempool_stats: AddrStats }>(`https://blockstream.info${path}`).catch(() => j<{ chain_stats: AddrStats; mempool_stats: AddrStats }>(`https://mempool.space${path}`)).catch(() => null);
  if (!s) return null;
  const balance = (s.chain_stats.funded_txo_sum - s.chain_stats.spent_txo_sum) / 1e8;
  const received = s.chain_stats.funded_txo_sum / 1e8;
  const kept = received > 0 ? balance / received : null;
  return { chain: "BTC", address: a, who, note, balance, usd: balance * price, received, kept, sends: s.chain_stats.spent_txo_count, moving: s.mempool_stats.spent_txo_count > 0, habit: habitOf(s.chain_stats.spent_txo_count, kept), explorer: `https://mempool.space/address/${a}`, kind: btcKind(a), deposits: s.chain_stats.funded_txo_count, txs: s.chain_stats.tx_count, unspent: s.chain_stats.funded_txo_count - s.chain_stats.spent_txo_count };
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
    return { chain: "ETH", address: a, who, note: contract ? `${note} (a contract, so it has no send count)` : note, balance, usd: balance * price, received: null, kept: null, sends, moving: false, habit: contract ? "never sent" : habitOf(sends, null), explorer: `https://etherscan.io/address/${a}`, kind: contract ? "smart contract" : code !== "0x" ? "person's wallet, delegating to a contract" : "person's wallet (single key)", deposits: null, txs: contract ? null : sends, unspent: null };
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

interface Scan { task?: { time?: string }; stats?: { requests?: number; uniqIPs?: number; dataLength?: number }; page?: { url?: string; domain?: string; title?: string; server?: string; country?: string; tlsAgeDays?: number; tlsValidDays?: number; tlsValidFrom?: string; tlsIssuer?: string; status?: string; ip?: string; asn?: string; asnname?: string; ptr?: string } }

/**
 * Public scans under a government ending, newest first, a hundred to a page.
 * More pages reach further back through the month; a page refused (the free
 * search allows only so many a minute) ends the read with what has arrived.
 */
async function scans(suffix: string, pages: number): Promise<{ results: (Scan & { sort?: unknown[] })[]; total: number }> {
  const results: (Scan & { sort?: unknown[] })[] = [];
  let total = 0;
  let after = "";
  for (let i = 0; i < pages; i++) {
    const r = await j<{ results?: (Scan & { sort?: unknown[] })[]; total?: number; has_more?: boolean }>(`https://urlscan.io/api/v1/search/?q=${encodeURIComponent(`page.domain:${suffix}`)}&size=100${after ? `&search_after=${encodeURIComponent(after)}` : ""}`, {}, 12_000).catch((e: unknown) => { if (i === 0) throw e; return null; });
    if (!r) break;
    total = Math.max(total, r.total ?? 0);
    const got = r.results ?? [];
    results.push(...got);
    const last = got[got.length - 1]?.sort;
    if (got.length < 100 || !Array.isArray(last)) break;
    after = last.join(",");
  }
  return { results, total };
}

export async function govSites(iso2: string, depth = 1) {
  const { suffix, assumed } = govSuffix(iso2);
  const r = await scans(suffix, depth);
  const hosts = new Map<string, { host: string; title: string; last: string; pages: number; server: string | null; hostedIn: string | null; newCert: boolean; ip: string | null; asn: string | null; network: string | null; issuer: string | null }>();
  const pages: { url: string; host: string; title: string; seen: string }[] = [];
  const seen = new Set<string>();
  for (const s of r.results) {
    const host = (s.page?.domain ?? "").toLowerCase();
    const url = s.page?.url ?? "";
    const time = s.task?.time ?? "";
    if (!host || !/^https?:\/\//.test(url) || !(host === suffix || host.endsWith(`.${suffix}`))) continue;
    const h = hosts.get(host);
    if (!h) hosts.set(host, { host, title: (s.page?.title ?? "").slice(0, 140), last: time, pages: 1, server: s.page?.server?.slice(0, 40) ?? null, hostedIn: s.page?.country ?? null, newCert: typeof s.page?.tlsAgeDays === "number" && s.page.tlsAgeDays <= 7, ip: s.page?.ip?.slice(0, 45) ?? null, asn: s.page?.asn?.slice(0, 12) ?? null, network: s.page?.asnname?.slice(0, 60) ?? null, issuer: s.page?.tlsIssuer?.slice(0, 60) ?? null });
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
    total: r.total || hosts.size,
    scanned: r.results.length,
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
  // the three usual places, asked at once: a slow or dead site must not be waited on three times over
  const PATHS = ["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml"];
  const tried = await Promise.all(PATHS.map((path) => getText(`https://${host}${path}`).then(parseSitemap).catch(() => null)));
  const at = tried.findIndex((p) => p && (p.index.length || p.urls.length));
  const found = at >= 0 ? tried[at]! : null;
  const from = at >= 0 ? PATHS[at]! : "";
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

/* ---------------------------------------------------------- infrastructure */

/**
 * What a government site runs on, from public records only: the DNS anyone
 * can ask (through Cloudflare's and Google's public resolvers), the network
 * that announces its address (Team Cymru's routing table), how its front
 * door answers, and the certificate the last public scan saw. Nothing is
 * probed beyond one ordinary page request.
 */
interface Dns { Answer?: { type: number; data: string }[] }
const T = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28 } as const;
export async function ask(name: string, type: keyof typeof T): Promise<string[]> {
  const q = `?name=${encodeURIComponent(name)}&type=${type}`;
  const r = await j<Dns>(`https://cloudflare-dns.com/dns-query${q}`, { headers: { accept: "application/dns-json" } }, 6000).catch(() => j<Dns>(`https://dns.google/resolve${q}`, {}, 6000)).catch(() => ({}) as Dns);
  return (r.Answer ?? []).filter((a) => a.type === T[type]).map((a) => a.data.replace(/^"|"$/g, "").replace(/" "/g, "").replace(/\.$/, "").slice(0, 400));
}
/** walk up from the host until some zone answers: nameservers and mail policy usually sit on a parent */
async function upward(host: string, type: keyof typeof T, prefix = "", keep: (v: string) => boolean = () => true): Promise<{ at: string; values: string[] } | null> {
  const labels = host.split(".");
  for (let i = 0; i < Math.min(labels.length - 1, 4); i++) {
    const zone = labels.slice(i).join(".");
    const values = (await ask(prefix + zone, type)).filter(keep);
    if (values.length) return { at: zone, values };
  }
  return null;
}
async function networkOf(ip: string) {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const [origin] = await ask(`${parts.reverse().join(".")}.origin.asn.cymru.com`, "TXT");
  if (!origin) return null;
  const [asn, range, country, registry] = origin.split("|").map((x) => x.trim());
  const first = (asn ?? "").split(" ")[0] ?? "";
  const [named] = first ? await ask(`AS${first}.asn.cymru.com`, "TXT") : [];
  return { asn: first ? `AS${first}` : null, name: named ? ((n) => (n.includes(" - ") ? n.split(" - ").slice(1).join(" - ") : n).replace(/,\s*[A-Z]{2}$/, "").trim().slice(0, 80))(named.split("|").pop()!.trim()) : null, range: range ?? null, country: country || null, registry: registry || null };
}
const WATCHED = ["strict-transport-security", "content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy"] as const;

export async function govInfra(host: string, answer: (url: string) => Promise<{ status: number; url: string; hops: string[]; headers: Record<string, string> }>) {
  const [v4, v6, alias, ns, mx, spf, dmarc, door, scan] = await Promise.all([
    ask(host, "A"), ask(host, "AAAA"), ask(host, "CNAME"),
    upward(host, "NS"), upward(host, "MX"),
    upward(host, "TXT", "", (v) => /^v=spf1/i.test(v)), upward(host, "TXT", "_dmarc.", (v) => /^v=DMARC1/i.test(v)),
    Promise.race([answer(`https://${host}/`), new Promise<never>((_, no) => setTimeout(() => no(new Error("no answer within five seconds")), 5000))]).catch((e: unknown) => ({ error: String((e as Error)?.message ?? e).slice(0, 120) })),
    j<{ results?: Scan[] }>(`https://urlscan.io/api/v1/search/?q=${encodeURIComponent(`page.domain:"${host}"`)}&size=1`, {}, 10_000).then((r) => r.results?.[0] ?? null).catch(() => null),
  ]);
  const ip = v4[0] ?? (scan?.page?.ip && !scan.page.ip.includes(":") ? scan.page.ip : null);
  const network = ip ? await networkOf(ip).catch(() => null) : null;
  const h = "headers" in door ? door.headers : null;
  return {
    addresses: { v4: v4.slice(0, 8), v6: v6.slice(0, 8) },
    alias: alias[0] ?? null,
    network: network ?? (scan?.page?.asn ? { asn: scan.page.asn, name: scan.page.asnname ?? null, range: null, country: scan.page.country ?? null, registry: null } : null),
    reverse: scan?.page?.ptr?.slice(0, 120) ?? null,
    nameservers: ns ? { zone: ns.at, hosts: ns.values.slice(0, 8).sort() } : null,
    mail: mx ? { zone: mx.at, hosts: mx.values.map((m) => m.replace(/^\d+\s+/, "")).filter((m) => m && m !== ".").slice(0, 6) } : null,
    spf: spf ? { zone: spf.at, record: spf.values[0]! } : null,
    dmarc: dmarc ? { zone: dmarc.at, record: dmarc.values[0]!, policy: dmarc.values[0]!.match(/\bp=(\w+)/i)?.[1]?.toLowerCase() ?? null } : null,
    door: "headers" in door
      ? { status: door.status, url: door.url, redirects: door.hops, server: h!["server"] ?? null, software: h!["x-powered-by"] ?? h!["x-generator"] ?? null, cdn: h!["cf-ray"] ? "Cloudflare" : h!["x-amz-cf-id"] ? "Amazon CloudFront" : h!["x-akamai-transformed"] || /akamai/i.test(h!["server"] ?? "") ? "Akamai" : h!["x-vercel-id"] ? "Vercel" : h!["x-served-by"]?.includes("cache-") ? "Fastly" : h!["x-sucuri-id"] ? "Sucuri" : h!["x-azure-ref"] ? "Azure Front Door" : null, protections: Object.fromEntries(WATCHED.map((k) => [k, h![k] ?? null])) }
      : { error: door.error },
    certificate: scan?.page?.tlsIssuer ? { issuer: scan.page.tlsIssuer.slice(0, 80), from: scan.page.tlsValidFrom ?? null, validDays: scan.page.tlsValidDays ?? null, seen: scan.task?.time ?? null } : null,
    lastScan: scan ? { time: scan.task?.time ?? null, ip: scan.page?.ip ?? null, requests: scan.stats?.requests ?? null, bytes: scan.stats?.dataLength ?? null, thirdPartyAddresses: scan.stats?.uniqIPs ?? null } : null,
    source: "DNS from Cloudflare's and Google's public resolvers; network from Team Cymru's routing table; the response from one ordinary request to the front page; certificate and page weight from the latest public scan on urlscan.io",
  };
}
