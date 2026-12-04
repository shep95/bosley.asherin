import { ask, govSites, j } from "./watch";

/**
 * What a nation's best-known sites stand on, followed link by link.
 *
 *   site  ->  the network that announces its address      (Team Cymru's routing table)
 *         ->  the networks that carry that network         (RIPEstat: seen directly upstream in public routing tables)
 *         ->  ... until a backbone: a network that pays no one to reach the rest of the internet
 *
 *   network or company  ->  its parent  ->  its owners  ->  ...   (Wikidata's parent-organisation and owned-by records)
 *
 * Government sites come from the month's public scans; companies are the
 * country's most widely documented ones (by how many Wikipedia editions
 * cover them). Every link carries where it was read. A link that no public
 * record states is not drawn.
 */

/** the backbones: networks generally counted as paying no one for transit */
const TIER1 = new Set([174, 701, 1239, 1299, 2914, 3257, 3320, 3356, 3491, 5511, 6453, 6461, 6762, 6830, 7018, 12956]);
const WD_UA = { "user-agent": "BosleyGlobalDesk/2.0 (+https://bosley.asherin.com)", accept: "application/sparql-results+json" };
type B = Record<string, { value: string } | undefined>;
const sparql = (q: string, ms: number) => j<{ results?: { bindings?: B[] } }>(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { headers: WD_UA }, ms).then((d) => d.results?.bindings ?? []);
const qid = (uri?: string) => uri?.match(/Q\d+$/)?.[0] ?? null;
const hostOf = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return null; } };
const named = (b: B, k: string) => { const v = b[k]?.value; return v && !/^Q\d+$/.test(v) ? v : null; };

export interface InfraNode { id: string; kind: "site" | "network" | "owner"; label: string; country: string | null; group?: "gov" | "company"; backbone?: boolean; registry?: string | null; what?: "person" | "state" | "organisation" }
export interface InfraEdge { from: string; to: string; kind: "hosted on" | "carried by" | "owned by"; weight?: number }

async function companies(iso2: string): Promise<{ name: string; host: string; q: string }[]> {
  const body = (extra: string) => `SELECT ?c ?cLabel ?site ?n WHERE { ?k wdt:P297 "${iso2}". ?c wdt:P17 ?k; wdt:P856 ?site; wikibase:sitelinks ?n. ${extra} SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } ORDER BY DESC(?n) LIMIT 40`;
  // listed companies first (a small, well-kept set); the wider kinds for countries with few listings
  const [listed, kinds] = await Promise.all([
    sparql(body("?c wdt:P414 ?exchange."), 10_000).catch(() => []),
    sparql(body("?c wdt:P31 ?t. VALUES ?t { wd:Q4830453 wd:Q891723 wd:Q6881511 wd:Q783794 wd:Q22687 wd:Q46970 }"), 10_000).catch(() => []),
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
  return out.sort((a, b) => b.n - a.n).slice(0, 10);
}

const cleanAs = (s: string) => (s.includes(" - ") ? s.split(" - ").slice(1).join(" - ") : s).replace(/,\s*[A-Z]{2}$/, "").trim().slice(0, 60);
async function asInfo(asn: number) {
  const [t] = await ask(`AS${asn}.asn.cymru.com`, "TXT").catch(() => []);
  const parts = (t ?? "").split("|").map((x) => x.trim());
  return { asn, name: parts[4] ? cleanAs(parts[4]) : `AS${asn}`, country: parts[1] || null, registry: parts[2] || null };
}
async function originOf(host: string): Promise<{ ip: string; asn: number } | null> {
  let [ip] = await ask(host, "A").catch(() => []);
  if (!ip) [ip] = await ask(`www.${host}`, "A").catch(() => []);
  if (!ip) return null;
  const [o] = await ask(`${ip.split(".").reverse().join(".")}.origin.asn.cymru.com`, "TXT").catch(() => []);
  const asn = Number((o ?? "").split("|")[0]?.trim().split(" ")[0]);
  return Number.isFinite(asn) && asn > 0 ? { ip, asn } : null;
}
/** the networks seen directly upstream of this one, strongest first */
async function upstreams(asn: number): Promise<{ asn: number; power: number }[]> {
  const d = await j<{ data?: { neighbours?: { asn: number; type: string; power: number }[] } }>(`https://stat.ripe.net/data/asn-neighbours/data.json?resource=AS${asn}`, {}, 7000).catch(() => null);
  const left = (d?.data?.neighbours ?? []).filter((n) => n.type === "left" && n.asn !== asn).sort((a, b) => b.power - a.power);
  const top = left[0]?.power ?? 0;
  return left.filter((n) => n.power >= top * 0.15).slice(0, 2).map((n) => ({ asn: n.asn, power: n.power }));
}

async function ownership(asns: number[], qids: string[]) {
  if (!asns.length && !qids.length) return [];
  const roots = [
    asns.length ? `{ VALUES ?asn { ${asns.map((a) => `"${a}"`).join(" ")} } ?root wdt:P3797 ?asn }` : "",
    qids.length ? `{ VALUES ?root { ${qids.map((q) => `wd:${q}`).join(" ")} } }` : "",
  ].filter(Boolean).join(" UNION ");
  const q = `SELECT DISTINCT ?root ?asn ?rootLabel ?a ?aLabel ?b ?bLabel ?bc ?human ?state WHERE { ${roots} ?root (wdt:P749|wdt:P127)* ?a. ?a (wdt:P749|wdt:P127) ?b. FILTER(?a != ?b) OPTIONAL { ?b wdt:P17 ?k. ?k wdt:P297 ?bc } BIND(EXISTS { ?b wdt:P31 wd:Q5 } AS ?human) BIND(EXISTS { ?b wdt:P31/wdt:P279* wd:Q7275 } AS ?state) SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } LIMIT 500`;
  return sparql(q, 11_000);
}

export async function infraMap(iso2: string) {
  const [gov, firms] = await Promise.all([
    govSites(iso2).catch(() => null),
    companies(iso2).catch(() => []),
  ]);
  const govHosts = (gov?.hosts ?? []).filter((h) => !/^(mta-sts|autodiscover|mail|webmail|smtp)\./.test(h.host)).slice(0, 10);
  if (!govHosts.length && !firms.length) throw new Error("no sites on record for this country");

  const nodes = new Map<string, InfraNode>();
  const edges = new Map<string, InfraEdge>();
  const link = (e: InfraEdge) => { if (e.from !== e.to) edges.set(`${e.from}>${e.to}>${e.kind}`, e); };

  // 1. every site to the network announcing its address
  const origins = await Promise.all([
    ...govHosts.map(async (h) => ({ host: h.host, label: h.title && !/^(welcome|home|error|just a moment)/i.test(h.title) ? h.title.slice(0, 60) : h.host, group: "gov" as const, q: null as string | null, o: h.asn && /^AS\d+$/.test(h.asn) && h.ip ? { ip: h.ip, asn: Number(h.asn.slice(2)) } : await originOf(h.host) })),
    ...firms.map(async (f) => ({ host: f.host, label: f.name, group: "company" as const, q: f.q as string | null, o: await originOf(f.host) })),
  ]);
  const level1 = new Set<number>();
  const unplaced: string[] = [];
  for (const s of origins) {
    nodes.set(`site:${s.host}`, { id: `site:${s.host}`, kind: "site", label: s.label, country: iso2, group: s.group });
    if (!s.o) { unplaced.push(s.host); continue; }
    level1.add(s.o.asn);
    link({ from: `site:${s.host}`, to: `as:${s.o.asn}`, kind: "hosted on" });
  }

  // 2. each network to the networks that carry it, until a backbone (three steps at most); ownership is read meanwhile
  const owned = ownership([...level1].slice(0, 20), firms.map((f) => f.q)).catch(() => null);
  const known = new Set<number>(level1);
  let frontier = [...level1].filter((a) => !TIER1.has(a)).slice(0, 16);
  for (let depth = 0; depth < 3 && frontier.length; depth++) {
    const found = await Promise.all(frontier.map(async (a) => ({ a, ups: await upstreams(a) })));
    const next: number[] = [];
    for (const { a, ups } of found)
      for (const u of ups) {
        link({ from: `as:${a}`, to: `as:${u.asn}`, kind: "carried by", weight: u.power });
        if (!known.has(u.asn)) { known.add(u.asn); if (!TIER1.has(u.asn)) next.push(u.asn); }
      }
    frontier = next.slice(0, 12);
  }
  const infos = await Promise.all([...known].map(asInfo));
  for (const i of infos) nodes.set(`as:${i.asn}`, { id: `as:${i.asn}`, kind: "network", label: i.name, country: i.country, registry: i.registry, backbone: TIER1.has(i.asn) });

  // 3. who owns the networks and the companies
  const rows = await owned;
  const rootId = new Map<string, string>();
  for (const s of origins) if (s.q) rootId.set(s.q, `site:${s.host}`);
  for (const b of rows ?? []) {
    const root = qid(b["root"]?.value), a = qid(b["a"]?.value), bb = qid(b["b"]?.value);
    const label = named(b, "bLabel");
    if (!root || !a || !bb || !label) continue;
    const asn = Number(b["asn"]?.value);
    if (asn && nodes.has(`as:${asn}`)) rootId.set(root, `as:${asn}`);
    const from = rootId.get(a) ?? `own:${a}`;
    if (from.startsWith("own:") && !nodes.has(from)) { const al = named(b, "aLabel"); if (!al) continue; nodes.set(from, { id: from, kind: "owner", label: al.slice(0, 60), country: null, what: "organisation" }); }
    const to = rootId.get(bb) ?? `own:${bb}`;
    if (to.startsWith("own:")) nodes.set(to, { id: to, kind: "owner", label: label.slice(0, 60), country: b["bc"]?.value ?? nodes.get(to)?.country ?? null, what: b["human"]?.value === "true" ? "person" : b["state"]?.value === "true" ? "state" : "organisation" });
    link({ from, to, kind: "owned by" });
  }
  // keep only owners reachable from something on the map
  const reach = new Set<string>([...nodes.values()].filter((n) => n.kind !== "owner").map((n) => n.id));
  for (let grew = true; grew; ) { grew = false; for (const e of edges.values()) if (e.kind === "owned by" && reach.has(e.from) && !reach.has(e.to)) { reach.add(e.to); grew = true; } }
  for (const id of [...nodes.keys()]) if (!reach.has(id)) nodes.delete(id);
  for (const [k, e] of [...edges]) if (!nodes.has(e.from) || !nodes.has(e.to)) edges.delete(k);

  const placed = origins.filter((s) => s.o);
  const abroad = placed.filter((s) => { const c = nodes.get(`as:${s.o!.asn}`)?.country; return c && c !== iso2; }).length;
  return {
    country: iso2,
    nodes: [...nodes.values()],
    edges: [...edges.values()],
    counts: { sites: origins.length, gov: govHosts.length, companies: firms.length, placed: placed.length, abroad, networks: level1.size, backbones: [...known].filter((a) => TIER1.has(a)).length },
    unplaced,
    ownershipRead: rows !== null,
    source: "site addresses from public DNS; the announcing network from Team Cymru's routing table; carriers from RIPEstat (networks seen directly upstream in public routing tables); owners from Wikidata; government sites from urlscan.io's public scans; companies from Wikidata, ordered by how many Wikipedia editions cover them",
  };
}
