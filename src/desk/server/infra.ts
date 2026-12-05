import { govSuffix } from "../gov";
import { ask, govSites, j } from "./watch";

/**
 * What a nation's government and best-known companies stand on, followed
 * link by link, from public records only.
 *
 *   site  ->  the network that announces its address      (urlscan.io's scan record, else Team Cymru's routing table)
 *         ->  the networks that carry that network         (RIPEstat: seen directly upstream in public routing tables)
 *         ->  ... until a backbone: a network that pays no one to reach the rest of the internet
 *   zone  ->  who answers for its names, who takes its mail (public DNS), and where those providers' networks are registered
 *   network or company  ->  its parent  ->  its owners  ->  ...   (Wikidata)
 *
 * A link is drawn only where a public record states it.
 */

/** the backbones: networks generally counted as paying no one for transit */
export const TIER1 = new Set([174, 701, 1239, 1299, 2914, 3257, 3320, 3356, 3491, 5511, 6453, 6461, 6762, 6830, 7018, 12956]);
const WD_UA = { "user-agent": "BosleyGlobalDesk/2.0 (+https://bosley.asherin.com)", accept: "application/sparql-results+json" };
type B = Record<string, { value: string } | undefined>;
export const sparql = (q: string, ms: number) => j<{ results?: { bindings?: B[] } }>(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { headers: WD_UA }, ms).then((d) => d.results?.bindings ?? []);
export const qid = (uri?: string) => uri?.match(/Q\d+$/)?.[0] ?? null;
export const hostOf = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return null; } };
export const named = (b: B, k: string) => { const v = b[k]?.value; return v && !/^Q\d+$/.test(v) ? v : null; };

/** run at most `n` at once: hundreds of lookups, without flooding the resolvers */
export async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]!); } }));
  return out;
}

/** one company behind many network names: Amazon's two networks, Google's several, are one operator */
export function operatorOf(name: string): string {
  const n = name.toLowerCase();
  const KNOWN: [RegExp, string][] = [
    [/amazon|aws/, "Amazon"], [/google/, "Google"], [/microsoft|azure/, "Microsoft"], [/cloudflare/, "Cloudflare"], [/akamai|linode/, "Akamai"],
    [/fastly/, "Fastly"], [/digitalocean/, "DigitalOcean"], [/\bovh/, "OVH"], [/hetzner/, "Hetzner"], [/oracle/, "Oracle"], [/alibaba|aliyun/, "Alibaba"],
    [/tencent/, "Tencent"], [/huawei/, "Huawei"], [/incapsula|imperva/, "Imperva"], [/sucuri/, "Sucuri"], [/godaddy|secureserver/, "GoDaddy"],
    [/hostinger/, "Hostinger"], [/contabo/, "Contabo"], [/vultr|choopa/, "Vultr"], [/ionos|1&1|oneandone/, "IONOS"], [/automattic/, "Automattic"],
    [/vercel/, "Vercel"], [/netlify/, "Netlify"], [/github/, "GitHub (Microsoft)"], [/yandex/, "Yandex"], [/unified layer|bluehost|newfold|hostgator|websitewelcome/, "Newfold Digital"],
  ];
  for (const [re, op] of KNOWN) if (re.test(n)) return op;
  return name.trim().slice(0, 60);
}

export const cleanAs = (s: string) => (s.includes(" - ") ? s.split(" - ").slice(1).join(" - ") : s).replace(/,\s*[A-Z]{2}$/, "").trim().slice(0, 60);
export async function asInfo(asn: number) {
  const [t] = await ask(`AS${asn}.asn.cymru.com`, "TXT").catch(() => []);
  const parts = (t ?? "").split("|").map((x) => x.trim());
  return { asn, name: parts[4] ? cleanAs(parts[4]) : `AS${asn}`, country: parts[1] || null, registry: parts[2] || null, allocated: parts[3] || null };
}
export async function originOf(host: string): Promise<{ ip: string; asn: number } | null> {
  let [ip] = await ask(host, "A").catch(() => []);
  if (!ip || !/^\d+\.\d+\.\d+\.\d+$/.test(ip)) [ip] = await ask(`www.${host}`, "A").catch(() => []);
  if (!ip || !/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return null;
  const [o] = await ask(`${ip.split(".").reverse().join(".")}.origin.asn.cymru.com`, "TXT").catch(() => []);
  const asn = Number((o ?? "").split("|")[0]?.trim().split(" ")[0]);
  return Number.isFinite(asn) && asn > 0 ? { ip, asn } : null;
}
/** the networks seen directly upstream of this one, strongest first */
export async function neighbours(asn: number) {
  const d = await j<{ data?: { neighbours?: { asn: number; type: string; power: number }[] } }>(`https://stat.ripe.net/data/asn-neighbours/data.json?resource=AS${asn}`, {}, 7000).catch(() => null);
  const all = (d?.data?.neighbours ?? []).filter((n) => n.asn !== asn);
  return { up: all.filter((n) => n.type === "left").sort((a, b) => b.power - a.power), down: all.filter((n) => n.type === "right").length, peers: all.length };
}
async function upstreams(asn: number) {
  const { up } = await neighbours(asn);
  const top = up[0]?.power ?? 0;
  return up.filter((n) => n.power >= top * 0.15).slice(0, 2).map((n) => ({ asn: n.asn, power: n.power }));
}

/** the country's most widely documented companies with a website, listed ones first */
async function companies(iso2: string, n: number): Promise<{ name: string; host: string; q: string }[]> {
  const body = (extra: string) => `SELECT ?c ?cLabel ?site ?n WHERE { ?k wdt:P297 "${iso2}". ?c wdt:P17 ?k; wdt:P856 ?site; wikibase:sitelinks ?n. ${extra} SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } ORDER BY DESC(?n) LIMIT ${n * 2}`;
  const [listed, kinds] = await Promise.all([
    sparql(body("?c wdt:P414 ?exchange."), 12_000).catch(() => []),
    sparql(body("?c wdt:P31 ?t. VALUES ?t { wd:Q4830453 wd:Q891723 wd:Q6881511 wd:Q783794 wd:Q22687 wd:Q46970 wd:Q1616075 wd:Q270791 }"), 12_000).catch(() => []),
  ]);
  const seen = new Set<string>();
  const out: { name: string; host: string; q: string; n: number }[] = [];
  for (const b of [...listed, ...kinds]) {
    const host = hostOf(b["site"]?.value ?? "");
    const q = qid(b["c"]?.value);
    const name = named(b, "cLabel");
    if (!host || !q || !name || seen.has(host) || seen.has(q)) continue;
    seen.add(host); seen.add(q);
    out.push({ name, host, q, n: Number(b["n"]?.value ?? 0) });
  }
  return out.sort((a, b) => b.n - a.n).slice(0, n);
}

async function ownership(asns: number[], qids: string[]) {
  if (!asns.length && !qids.length) return [];
  const roots = [
    asns.length ? `{ VALUES ?asn { ${asns.map((a) => `"${a}"`).join(" ")} } ?root wdt:P3797 ?asn }` : "",
    qids.length ? `{ VALUES ?root { ${qids.map((q) => `wd:${q}`).join(" ")} } }` : "",
  ].filter(Boolean).join(" UNION ");
  const q = `SELECT DISTINCT ?root ?asn ?a ?aLabel ?b ?bLabel ?bc ?human ?state WHERE { ${roots} ?root (wdt:P749|wdt:P127)* ?a. ?a (wdt:P749|wdt:P127) ?b. FILTER(?a != ?b) OPTIONAL { ?b wdt:P17 ?k. ?k wdt:P297 ?bc } BIND(EXISTS { ?b wdt:P31 wd:Q5 } AS ?human) BIND(EXISTS { ?b wdt:P31/wdt:P279* wd:Q7275 } AS ?state) SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } LIMIT 800`;
  return sparql(q, 12_000);
}

export interface InfraNode { id: string; kind: "site" | "network" | "owner"; label: string; country: string | null; group?: "gov" | "company"; host?: string; q?: string; backbone?: boolean; registry?: string | null; operator?: string; what?: "person" | "state" | "organisation" }
export interface InfraEdge { from: string; to: string; kind: "hosted on" | "carried by" | "owned by"; weight?: number }

const SKIP = /^(mta-sts|autodiscover|autoconfig|mail|webmail|smtp|imap|pop|cpanel|webdisk|cpcalendars|cpcontacts|_dmarc|lyncdiscover|sip|enterpriseregistration|enterpriseenrollment)\./;

/** the sites to follow for a country: read once and shared by the hosting map and the names-and-mail read for ten minutes */
const lists = new Map<string, { at: number; p: Promise<{ gov: Awaited<ReturnType<typeof govSites>> | null; firms: Awaited<ReturnType<typeof companies>> }> }>();
export function siteList(iso2: string, depth = 4) {
  const k = `${iso2}:${depth}`;
  const hit = lists.get(k);
  if (hit && Date.now() - hit.at < 600_000) return hit.p;
  const p = Promise.all([govSites(iso2, depth).catch(() => null), companies(iso2, 40).catch(() => [])]).then(([gov, firms]) => ({ gov, firms }));
  lists.set(k, { at: Date.now(), p });
  if (lists.size > 40) lists.delete(lists.keys().next().value!);
  return p;
}

export async function infraMap(iso2: string, depth = 4) {
  const { gov, firms } = await siteList(iso2, depth);
  const govHosts = (gov?.hosts ?? []).filter((h) => !SKIP.test(h.host)).slice(0, 400);
  if (!govHosts.length && !firms.length) throw new Error("no sites on record for this country");

  const nodes = new Map<string, InfraNode>();
  const edges = new Map<string, InfraEdge>();
  const link = (e: InfraEdge) => { if (e.from !== e.to) edges.set(`${e.from}>${e.to}>${e.kind}`, e); };

  // 1. every site to the network announcing its address: from the scan record when it carries one, else from DNS
  const fromScan = (asn: string | null | undefined) => (asn && /^AS\d+$/.test(asn) ? Number(asn.slice(2)) : null);
  const looked = await pool([...govHosts.filter((h) => !fromScan(h.asn)).slice(0, 60).map((h) => h.host), ...firms.map((f) => f.host)], 16, async (h) => [h, await originOf(h)] as const);
  const dnsOrigin = new Map(looked);
  const sites = [
    ...govHosts.map((h) => ({ host: h.host, label: h.title && !/^(welcome|home|index|error|just a moment|404|403|not found|attention required)/i.test(h.title) ? h.title.slice(0, 70) : h.host, group: "gov" as const, q: undefined as string | undefined, asn: fromScan(h.asn) ?? dnsOrigin.get(h.host)?.asn ?? null })),
    ...firms.map((f) => ({ host: f.host, label: f.name, group: "company" as const, q: f.q, asn: dnsOrigin.get(f.host)?.asn ?? null })),
  ];
  const tally = new Map<number, number>();
  const unplaced: string[] = [];
  for (const s of sites) {
    nodes.set(`site:${s.host}`, { id: `site:${s.host}`, kind: "site", label: s.label, country: iso2, group: s.group, host: s.host, ...(s.q ? { q: s.q } : {}) });
    if (!s.asn) { unplaced.push(s.host); continue; }
    tally.set(s.asn, (tally.get(s.asn) ?? 0) + 1);
    link({ from: `site:${s.host}`, to: `as:${s.asn}`, kind: "hosted on" });
  }

  // 2. the busiest host networks to the networks that carry them, until a backbone (three steps at most)
  const hostNets = [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([a]) => a);
  const owned = ownership(hostNets.slice(0, 25), firms.map((f) => f.q)).catch(() => null);
  const known = new Set<number>(hostNets);
  let frontier = hostNets.filter((a) => !TIER1.has(a)).slice(0, 22);
  for (let step = 0; step < 3 && frontier.length; step++) {
    const found = await pool(frontier, 8, async (a) => ({ a, ups: await upstreams(a) }));
    const next: number[] = [];
    for (const { a, ups } of found)
      for (const u of ups) {
        link({ from: `as:${a}`, to: `as:${u.asn}`, kind: "carried by", weight: u.power });
        if (!known.has(u.asn)) { known.add(u.asn); if (!TIER1.has(u.asn)) next.push(u.asn); }
      }
    frontier = next.slice(0, 14);
  }
  const infos = await pool([...known], 16, asInfo);
  for (const i of infos) nodes.set(`as:${i.asn}`, { id: `as:${i.asn}`, kind: "network", label: i.name, country: i.country, registry: i.registry, backbone: TIER1.has(i.asn), operator: operatorOf(i.name) });

  // 3. who owns the networks and the companies
  const rows = await owned;
  const rootId = new Map<string, string>();
  for (const s of sites) if (s.q) rootId.set(s.q, `site:${s.host}`);
  for (const b of rows ?? []) {
    const root = qid(b["root"]?.value), a = qid(b["a"]?.value), bb = qid(b["b"]?.value);
    const label = named(b, "bLabel");
    if (!root || !a || !bb || !label) continue;
    const asn = Number(b["asn"]?.value);
    if (asn && nodes.has(`as:${asn}`)) rootId.set(root, `as:${asn}`);
    const from = rootId.get(a) ?? `own:${a}`;
    if (from.startsWith("own:") && !nodes.has(from)) { const al = named(b, "aLabel"); if (!al) continue; nodes.set(from, { id: from, kind: "owner", label: al.slice(0, 60), country: null, q: a, what: "organisation" }); }
    const to = rootId.get(bb) ?? `own:${bb}`;
    if (to.startsWith("own:")) nodes.set(to, { id: to, kind: "owner", label: label.slice(0, 60), country: b["bc"]?.value ?? nodes.get(to)?.country ?? null, q: bb, what: b["human"]?.value === "true" ? "person" : b["state"]?.value === "true" ? "state" : "organisation" });
    link({ from, to, kind: "owned by" });
  }
  const reach = new Set<string>([...nodes.values()].filter((n) => n.kind !== "owner").map((n) => n.id));
  for (let grew = true; grew; ) { grew = false; for (const e of edges.values()) if (e.kind === "owned by" && reach.has(e.from) && !reach.has(e.to)) { reach.add(e.to); grew = true; } }
  for (const id of [...nodes.keys()]) if (!reach.has(id)) nodes.delete(id);
  for (const [k, e] of [...edges]) if (!nodes.has(e.from) || !nodes.has(e.to)) edges.delete(k);

  const placed = sites.filter((s) => s.asn);
  const abroad = (g?: "gov" | "company") => placed.filter((s) => (!g || s.group === g) && (() => { const c = nodes.get(`as:${s.asn}`)?.country; return !!c && c !== iso2; })()).length;
  return {
    country: iso2,
    suffix: gov?.suffix ?? govSuffix(iso2).suffix,
    nodes: [...nodes.values()],
    edges: [...edges.values()],
    counts: { sites: sites.length, gov: govHosts.length, companies: firms.length, placed: placed.length, abroad: abroad(), govPlaced: placed.filter((s) => s.group === "gov").length, govAbroad: abroad("gov"), networks: tally.size, backbones: [...known].filter((a) => TIER1.has(a)).length, scans: gov?.scanned ?? 0 },
    unplaced,
    ownershipRead: rows !== null,
    source: "government sites and their addresses from urlscan.io's public scans this month; other addresses from public DNS; the announcing network and where it is registered from Team Cymru's routing table; carriers from RIPEstat (networks seen directly upstream in public routing tables); owners from Wikidata; companies from Wikidata, ordered by how many Wikipedia editions cover them",
  };
}
export type InfraMap = Awaited<ReturnType<typeof infraMap>>;

/* ------------------------------------------------------- names and mail */

const SECOND = /^(co|com|org|net|gov|go|gob|gouv|gv|ac|edu|or|ne|nic|mil|govt|info|biz|ltd|plc|sch|in|nom|web|res)$/;
/** the part of a name a registrar sells: example.co.ke, not shop.example.co.ke */
export function zoneOf(host: string): string {
  const l = host.toLowerCase().replace(/\.$/, "").split(".");
  if (l.length <= 2) return l.join(".");
  return l[l.length - 1]!.length === 2 && SECOND.test(l[l.length - 2]!) ? l.slice(-3).join(".") : l.slice(-2).join(".");
}
/** the zone a government host belongs to: the label right under the government ending */
export function govZoneOf(host: string, suffix: string): string {
  if (host === suffix || !host.endsWith(`.${suffix}`)) return suffix;
  const rest = host.slice(0, -suffix.length - 1).split(".");
  return `${rest[rest.length - 1]}.${suffix}`;
}
const DNS_PROVIDERS: [RegExp, string][] = [
  [/\.ns\.cloudflare\.com$/, "Cloudflare"], [/awsdns-/, "Amazon"], [/azure-dns\./, "Microsoft"], [/googledomains\.com$|\.google\.com$/, "Google"],
  [/\.akam\.net$|akamaiedge|akadns|linode\.com$/, "Akamai"], [/domaincontrol\.com$|secureserver/, "GoDaddy"], [/registrar-servers\.com$/, "Namecheap"],
  [/hostgator|websitewelcome|bluehost|hostmonster|justhost/, "Newfold Digital"], [/dnsmadeeasy/, "DNS Made Easy"], [/ultradns/, "UltraDNS (Vercara)"],
  [/nsone\.net$/, "NS1 (IBM)"], [/dynect\.net$/, "Oracle"], [/ovh\.(net|com)$/, "OVH"], [/hetzner|your-server\.de$/, "Hetzner"], [/digitalocean\.com$/, "DigitalOcean"],
  [/hichina\.com$|alidns\.com$|aliyun/, "Alibaba"], [/dnspod|qq\.com$/, "Tencent"], [/yandex/, "Yandex"], [/wixdns/, "Wix"], [/squarespacedns/, "Squarespace"],
  [/vercel-dns/, "Vercel"], [/cscdns|cscglobal/, "CSC"], [/markmonitor/, "MarkMonitor"], [/hostinger|dns-parking/, "Hostinger"], [/ui-dns|1and1|ionos/, "IONOS"],
  [/huaweicloud/, "Huawei"], [/netlify/, "Netlify"], [/afrihost/, "Afrihost"], [/name\.com$/, "Name.com"], [/gandi\.net$/, "Gandi"], [/porkbun/, "Porkbun"],
];
const MAIL_PROVIDERS: [RegExp, string][] = [
  [/outlook\.com$|protection\.outlook|office365|hotmail/, "Microsoft"], [/google\.com$|googlemail\.com$|gmail/, "Google"], [/zoho/, "Zoho"],
  [/pphosted\.com$|ppe-hosted|proofpoint/, "Proofpoint"], [/mimecast/, "Mimecast"], [/barracudanetworks/, "Barracuda"], [/messagelabs|symantec/, "Broadcom"],
  [/iphmx\.com$|ironport/, "Cisco"], [/secureserver\.net$/, "GoDaddy"], [/amazonaws\.com$|awsapps/, "Amazon"], [/mx\.cloudflare\.net$/, "Cloudflare"],
  [/yandex/, "Yandex"], [/mail\.ru$/, "VK"], [/qq\.com$|exmail/, "Tencent"], [/aliyun|mxhichina|alibaba/, "Alibaba"], [/trendmicro|tmes/, "Trend Micro"],
  [/fortimail|fortinet/, "Fortinet"], [/sophos/, "Sophos"], [/mxrouting/, "MXroute"], [/hostinger/, "Hostinger"], [/ovh\.(net|com)$/, "OVH"],
  [/titan\.email/, "Titan"], [/messagingengine|fastmail/, "Fastmail"], [/icloud\.com$/, "Apple"], [/hostgator|websitewelcome|bluehost/, "Newfold Digital"],
];
const providerOf = (host: string, list: [RegExp, string][], zone: string, govSuffix: string) => {
  const h = host.toLowerCase().replace(/\.$/, "");
  for (const [re, name] of list) if (re.test(h)) return { key: name, name, own: false };
  const z = zoneOf(h);
  const own = z === zone || h.endsWith(`.${govSuffix}`) || h === govSuffix;
  return { key: z, name: own ? `run in-house (${z})` : z, own };
};

export async function infraDns(iso2: string, depth = 4) {
  const { gov, firms } = await siteList(iso2, depth);
  const suffix = gov?.suffix ?? govSuffix(iso2).suffix;
  const zones = new Map<string, "gov" | "company">();
  for (const h of gov?.hosts ?? []) { const z = govZoneOf(h.host, suffix); if (!zones.has(z)) zones.set(z, "gov"); }
  for (const f of firms) { const z = zoneOf(f.host); if (!zones.has(z)) zones.set(z, "company"); }
  if (!zones.size) throw new Error("no sites on record for this country");
  const list = [...zones.entries()].slice(0, 180);
  const read = await pool(list, 16, async ([zone, group]) => {
    const [ns, mx] = await Promise.all([ask(zone, "NS").catch(() => []), ask(zone, "MX").catch(() => [])]);
    const mxHosts = mx.map((x) => x.replace(/^\d+\s+/, "").replace(/\.$/, "")).filter((x) => x && x !== ".");
    return { zone, group, nsHosts: ns.map((x) => x.replace(/\.$/, "")).sort().slice(0, 6), mxHosts: mxHosts.slice(0, 4) };
  });
  const providers = new Map<string, { key: string; name: string; own: boolean; probe: string; asn: number | null; network: string | null; country: string | null }>();
  const rows = read.map((r) => {
    const ns = r.nsHosts[0] ? providerOf(r.nsHosts[0], DNS_PROVIDERS, r.zone, suffix) : null;
    const mx = r.mxHosts[0] ? providerOf(r.mxHosts[0], MAIL_PROVIDERS, r.zone, suffix) : null;
    if (ns && !providers.has(`dns:${ns.key}`)) providers.set(`dns:${ns.key}`, { ...ns, probe: r.nsHosts[0]!, asn: null, network: null, country: null });
    if (mx && !providers.has(`mail:${mx.key}`)) providers.set(`mail:${mx.key}`, { ...mx, probe: r.mxHosts[0]!, asn: null, network: null, country: null });
    return { zone: r.zone, group: r.group, dns: ns?.key ?? null, mail: mx?.key ?? null, nsHosts: r.nsHosts, mxHosts: r.mxHosts };
  });
  // where each provider's servers are announced from, and where that network is registered
  await pool([...providers.values()], 12, async (p) => {
    const o = await originOf(p.probe);
    if (!o) return;
    const i = await asInfo(o.asn);
    p.asn = o.asn; p.network = i.name; p.country = i.country;
  });
  const roll = (kind: "dns" | "mail") => {
    const by = new Map<string, { key: string; name: string; own: boolean; asn: number | null; network: string | null; country: string | null; zones: number; gov: number; company: number }>();
    for (const r of rows) {
      const k = r[kind];
      if (!k) continue;
      const p = providers.get(`${kind}:${k}`)!;
      const e = by.get(k) ?? { key: k, name: p.name, own: p.own, asn: p.asn, network: p.network, country: p.country, zones: 0, gov: 0, company: 0 };
      e.zones++; e[r.group]++;
      by.set(k, e);
    }
    return [...by.values()].sort((a, b) => b.zones - a.zones);
  };
  const dns = roll("dns"), mail = roll("mail");
  const abroad = (xs: typeof dns) => xs.filter((x) => x.country && x.country !== iso2).reduce((s, x) => s + x.zones, 0);
  return {
    country: iso2,
    zones: rows,
    dns, mail,
    counts: { zones: rows.length, govZones: rows.filter((r) => r.group === "gov").length, dnsAbroad: abroad(dns), mailAbroad: abroad(mail), noMail: rows.filter((r) => !r.mail).length, dnsRead: rows.filter((r) => r.dns).length, mailRead: rows.filter((r) => r.mail).length },
    source: "name servers and mail servers from Cloudflare's and Google's public DNS resolvers; each provider's network and where it is registered from Team Cymru's routing table",
  };
}
export type InfraDns = Awaited<ReturnType<typeof infraDns>>;

/* ------------------------------------------------------------ the world */

export interface HostSnap { country: string; at: string; gov: number; govPlaced: number; govAbroad: number; companies: number; operators: { op: string; asn: number; name: string; country: string | null; gov: number; company: number }[] }
export interface DnsSnap { country: string; at: string; zones: number; govZones: number; dns: { op: string; country: string | null; zones: number; gov: number }[]; mail: { op: string; country: string | null; zones: number; gov: number }[] }

export function hostSnap(m: InfraMap): HostSnap {
  const node = new Map(m.nodes.map((n) => [n.id, n]));
  const by = new Map<number, HostSnap["operators"][number]>();
  for (const e of m.edges) if (e.kind === "hosted on") {
    const asn = Number(e.to.slice(3));
    const n = node.get(e.to);
    const s = node.get(e.from);
    if (!n || !s) continue;
    const o = by.get(asn) ?? { op: n.operator ?? operatorOf(n.label), asn, name: n.label, country: n.country, gov: 0, company: 0 };
    o[s.group === "gov" ? "gov" : "company"]++;
    by.set(asn, o);
  }
  return { country: m.country, at: new Date().toISOString(), gov: m.counts.gov, govPlaced: m.counts.govPlaced, govAbroad: m.counts.govAbroad, companies: m.counts.companies, operators: [...by.values()].sort((a, b) => b.gov + b.company - a.gov - a.company).slice(0, 60) };
}
export function dnsSnap(d: InfraDns): DnsSnap {
  const op = (x: InfraDns["dns"][number]) => ({ op: x.own ? "run in-house" : operatorOf(x.name), country: x.country, zones: x.zones, gov: x.gov });
  return { country: d.country, at: new Date().toISOString(), zones: d.counts.zones, govZones: d.counts.govZones, dns: d.dns.slice(0, 40).map(op), mail: d.mail.slice(0, 40).map(op) };
}

/** who the governments of the world lean on, from every nation mapped so far */
export function worldView(all: HostSnap[], dns: DnsSnap[]) {
  // a nation with no government site in public scans is counted, but cannot weigh on anything
  const hosts = all.filter((h) => h.govPlaced > 0);
  const total = hosts.reduce((s, h) => s + h.govPlaced, 0);
  const lean = <T extends { op: string; country: string | null; gov: number }>(rows: { country: string; items: T[] }[], weight: (t: T) => number) => {
    const by = new Map<string, { op: string; countries: Set<string>; gov: number; registered: Map<string, number> }>();
    for (const r of rows) for (const t of r.items) {
      if (!weight(t)) continue;
      const e = by.get(t.op) ?? { op: t.op, countries: new Set<string>(), gov: 0, registered: new Map() };
      e.countries.add(r.country); e.gov += weight(t);
      if (t.country) e.registered.set(t.country, (e.registered.get(t.country) ?? 0) + weight(t));
      by.set(t.op, e);
    }
    return [...by.values()].map((e) => ({ op: e.op, nations: e.countries.size, gov: e.gov, registered: [...e.registered.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, nationList: [...e.countries].sort() })).sort((a, b) => b.nations - a.nations || b.gov - a.gov);
  };
  const hosting = lean(hosts.map((h) => ({ country: h.country, items: h.operators })), (o) => o.gov);
  const byJurisdiction = (() => {
    const by = new Map<string, { country: string; gov: number; nations: Set<string> }>();
    for (const h of hosts) for (const o of h.operators) {
      if (!o.gov || !o.country || o.country === h.country) continue;
      const e = by.get(o.country) ?? { country: o.country, gov: 0, nations: new Set<string>() };
      e.gov += o.gov; e.nations.add(h.country);
      by.set(o.country, e);
    }
    return [...by.values()].map((e) => ({ country: e.country, gov: e.gov, nations: e.nations.size })).sort((a, b) => b.nations - a.nations || b.gov - a.gov);
  })();
  const dnsLean = lean(dns.map((d) => ({ country: d.country, items: d.dns })), (o) => o.gov).filter((x) => x.op !== "run in-house");
  const mailLean = lean(dns.map((d) => ({ country: d.country, items: d.mail })), (o) => o.gov).filter((x) => x.op !== "run in-house");
  const dnsOf = new Map(dns.map((d) => [d.country, d]));
  const nations = hosts.map((h) => {
    const d = dnsOf.get(h.country);
    const top = (xs: { op: string; gov: number }[] | undefined) => (xs ?? []).filter((x) => x.gov).sort((a, b) => b.gov - a.gov)[0]?.op ?? null;
    return { country: h.country, at: h.at, gov: h.govPlaced, abroad: h.govAbroad, share: h.govPlaced ? h.govAbroad / h.govPlaced : null, host: top(h.operators), dns: top(d?.dns), mail: top(d?.mail), dnsAt: d?.at ?? null };
  }).sort((a, b) => (b.share ?? -1) - (a.share ?? -1));
  return {
    mapped: hosts.length, empty: all.length - hosts.length, withDns: dns.filter((d) => d.govZones > 0).length, govSites: total, govAbroad: hosts.reduce((s, h) => s + h.govAbroad, 0),
    oldest: hosts.map((h) => h.at).sort()[0] ?? null, newest: hosts.map((h) => h.at).sort().pop() ?? null,
    hosting: hosting.slice(0, 25), jurisdictions: byJurisdiction.slice(0, 20), dns: dnsLean.slice(0, 20), mail: mailLean.slice(0, 20), nations,
    source: "every nation this desk has mapped so far: government sites from urlscan.io's public scans, networks and where they are registered from Team Cymru, name and mail servers from public DNS",
  };
}
