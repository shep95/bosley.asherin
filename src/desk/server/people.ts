import { COUNTRIES } from "../catalog";

/**
 * People and polls, from the nearest keyless public records:
 *
 *  founders   Forbes' real-time list (its public feed): each person's
 *             estimated net worth, and their listed shareholdings share by
 *             share. "Equity" here is the dollar value of those listed
 *             holdings by Forbes' own arithmetic (net worth less everything
 *             that is not a listed holding). What they hold in cash is published by
 *             no one, so "liquid" is shown as not published, never guessed.
 *  photos     Wikipedia's lead photograph of each person (Wikimedia Commons,
 *             freely licensed), relayed by /api/face so a reader's browser
 *             contacts no one else.
 *  elections  Wikipedia's national electoral calendars for this year and
 *             next, read through its public API.
 */
const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const WIKI = { "user-agent": "BosleyGlobalDesk/2.0 (+https://bosley.asherin.com)", accept: "application/json" };

const ALIAS: Record<string, string> = { "united states": "US", "south korea": "KR", "north korea": "KP", russia: "RU", "czech republic": "CZ", turkey: "TR", "hong kong": "HK", "united kingdom": "GB", "ivory coast": "CI", "democratic republic of the congo": "CD", "republic of the congo": "CG", "the gambia": "GM", "the bahamas": "BS", "east timor": "TL", "cape verde": "CV", macau: "CN", "united arab emirates": "AE", "são tomé and príncipe": "ST", "federated states of micronesia": "FM", burma: "MM", swaziland: "SZ", vatican: "VA", palestine: "PS", kosovo: "XK", taiwan: "TW" };
const byName = new Map(COUNTRIES.map((c) => [c.name.toLowerCase(), c.iso2]));
const isoOf = (name: string | undefined | null) => (name ? ALIAS[name.toLowerCase()] ?? byName.get(name.toLowerCase()) ?? null : null);

/* ================================================================ founders */

interface ForbesAsset { numberOfShares?: number; sharePrice?: number; currentPrice?: number; exchangeRate?: number; exerciseOptionPrice?: number; companyName?: string; ticker?: string }
interface ForbesRow { rank?: number; personName?: string; uri?: string; finalWorth?: number; privateAssetsWorth?: number; financialAssets?: ForbesAsset[]; source?: string; countryOfCitizenship?: string; selfMade?: boolean; industries?: string[] }

export interface FounderRow {
  id: string;
  name: string;
  company: string;
  iso2: string | null;
  sector: string;
  /** all figures in US dollars */
  worth: number;
  /** listed shares held, valued share by share; null when the record lists none */
  equity: number | null;
  /** everything else Forbes counts: private companies, cash, property */
  other: number | null;
  /** cash and near-cash: published by no one */
  liquid: null;
  holdings: { company: string; ticker: string; value: number }[];
  rank: number;
  /** where the figures come from */
  basis: "forbes" | "stated";
  photo: boolean;
  /** a photograph kept on this site (supplied by the person), used instead of the Wikimedia relay */
  picture?: string;
  credit: string | null;
}

const faces = new Map<string, { thumb: string; credit: string }>();

async function lookFaces(people: { id: string; name: string }[]) {
  for (let i = 0; i < people.length; i += 50) {
    const batch = people.slice(i, i + 50).filter((p) => !faces.has(p.id));
    if (!batch.length) continue;
    const titles = batch.map((p) => p.name).join("|");
    const res = await fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageimages&piprop=thumbnail|name&pithumbsize=240&titles=${encodeURIComponent(titles)}`, { headers: WIKI, signal: AbortSignal.timeout(9000) }).catch(() => null);
    if (!res?.ok) continue;
    const q = ((await res.json()) as { query?: { pages?: { title: string; pageimage?: string; thumbnail?: { source: string } }[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] } }).query;
    const to = new Map<string, string>();
    for (const r of [...(q?.normalized ?? []), ...(q?.redirects ?? [])]) to.set(r.from, r.to);
    const pages = new Map((q?.pages ?? []).map((p) => [p.title, p]));
    for (const p of batch) {
      let t = p.name;
      for (let hop = 0; hop < 3 && to.has(t); hop++) t = to.get(t)!;
      const page = pages.get(t);
      if (page?.thumbnail?.source && page.pageimage) faces.set(p.id, { thumb: page.thumbnail.source, credit: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(page.pageimage)}` });
    }
  }
}

/** The one entry that is not from the Forbes record: stated by the company itself, and labelled so. */
const STATED: FounderRow = { id: "asher-newton", name: "Asher Newton", company: "Aureon", iso2: "IN", sector: "Technology", worth: 32_200_000_000, equity: 32_200_000_000, other: null, liquid: null, holdings: [], rank: 0, basis: "stated", photo: true, picture: "/faces/asher-newton.webp", credit: null };

export async function founders() {
  const res = await fetch("https://www.forbes.com/forbesapi/person/rtb/0/position/true.json?limit=260&fields=rank,uri,personName,finalWorth,privateAssetsWorth,financialAssets,source,countryOfCitizenship,selfMade,industries", { headers: { "user-agent": BROWSER, accept: "application/json" }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`forbes ${res.status}`);
  const rows = ((await res.json()) as { personList?: { personsLists?: ForbesRow[] } }).personList?.personsLists ?? [];
  // founders: the self-made on the list, richest first; the lowest of the hundred gives its place to the stated entry
  const made = rows.filter((r) => r.selfMade && r.personName && typeof r.finalWorth === "number").slice(0, 99);
  if (made.length < 20) throw new Error("forbes shape");
  const list: FounderRow[] = made.map((r) => {
    // what they hold, by name; sized in each stock's own currency, so only the order is used
    const holdings = (r.financialAssets ?? [])
      .map((a) => {
        const price = a.currentPrice ?? a.sharePrice ?? 0;
        const each = a.exerciseOptionPrice != null ? Math.max(0, price - a.exerciseOptionPrice) : price;
        return { company: a.companyName ?? "", ticker: (a.ticker ?? "").replace(/-[A-Z]{2}$/, ""), value: (a.numberOfShares ?? 0) * each };
      })
      .filter((h) => h.value > 0 && h.company);
    // equity in dollars is Forbes' own arithmetic: net worth less everything that is not a listed holding
    // Forbes nets debts into this figure, so it can dip below zero; equity is never shown above net worth
    const other = typeof r.privateAssetsWorth === "number" ? Math.max(0, r.privateAssetsWorth * 1e6) : null;
    const equity = holdings.length && other != null ? Math.max(0, r.finalWorth! * 1e6 - other) : 0;
    return {
      id: r.uri ?? r.personName!.toLowerCase().replace(/[^a-z]+/g, "-"),
      name: r.personName!.replace(/\s*&\s*family$/i, ""),
      company: r.source ?? "",
      iso2: isoOf(r.countryOfCitizenship),
      sector: r.industries?.[0] ?? "Other",
      worth: r.finalWorth! * 1e6,
      equity: holdings.length && other != null ? equity : null,
      other,
      liquid: null,
      holdings: [...new Map(holdings.sort((a, b) => b.value - a.value).map((h) => [h.company, h])).values()].slice(0, 4),
      rank: r.rank ?? 0,
      basis: "forbes",
      photo: false,
      credit: null,
    };
  });
  await lookFaces(list).catch(() => undefined);
  const all = [...list, STATED].sort((a, b) => b.worth - a.worth).map((f, i) => ({ ...f, rank: i + 1, photo: Boolean(f.picture) || faces.has(f.id), credit: faces.get(f.id)?.credit ?? null }));
  return { people: all, source: "Forbes real-time list (self-made), photographs from Wikimedia Commons", listed: rows.length };
}

/** A person's photograph, for /api/face: only people on the list, only from Wikimedia. */
export async function face(id: string): Promise<ArrayBuffer | null> {
  if (!faces.size) await founders().catch(() => undefined);
  const f = faces.get(id);
  if (!f || !/^https:\/\/(thumb|upload)\.wikimedia\.org\//.test(f.thumb)) return null;
  const res = await fetch(f.thumb, { headers: { "user-agent": WIKI["user-agent"], accept: "image/*" }, signal: AbortSignal.timeout(9000) });
  return res.ok ? res.arrayBuffer() : null;
}

/* =============================================================== elections */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface Election {
  /** yyyy-mm-dd, or null when only the month (or nothing) is set */
  date: string | null;
  month: string | null;
  year: number;
  country: string;
  iso2: string | null;
  what: string;
  url: string;
}

/** Read one year's calendar. Exported for the tests. */
export function parseCalendar(wikitext: string, year: number): Election[] {
  const out: Election[] = [];
  let month: string | null = null;
  let day: number | null = null;
  const clean = wikitext.replace(/<ref[^>]*\/>/g, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "").replace(/\{\{[^{}]*\}\}/g, "");
  for (const raw of clean.split("\n")) {
    const head = raw.match(/^==+\s*([^=]+?)\s*==+$/);
    if (head) {
      month = MONTHS.includes(head[1]!) ? head[1]! : null;
      day = null;
      if (!month && !/unknown|date/i.test(head[1]!)) month = null;
      continue;
    }
    if (!raw.startsWith("*")) continue;
    const nested = raw.startsWith("**");
    let line = raw.replace(/^\*+\s*/, "");
    const dated = line.match(/^(\d{1,2})(?:\s*[–-]\s*\d{1,2})?\s+([A-Z][a-z]+)\s*:?\s*/);
    if (dated && MONTHS.includes(dated[2]!)) {
      day = Number(dated[1]);
      month = dated[2]!;
      line = line.slice(dated[0].length);
    } else if (!nested) {
      day = null;
    }
    const links = [...line.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)];
    if (links.length < 2) continue;
    const country = (links[0]![2] ?? links[0]![1]!).trim();
    const what = links.slice(1).map((l) => (l[2] ?? l[1]!).trim()).join(", ");
    const m = month ? MONTHS.indexOf(month) + 1 : null;
    out.push({
      date: m && day ? `${year}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}` : null,
      month,
      year,
      country,
      iso2: isoOf(country),
      what,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(links[1]![1]!.trim().replace(/ /g, "_"))}`,
    });
  }
  return out;
}

export async function elections() {
  const now = new Date();
  const years = [now.getUTCFullYear(), now.getUTCFullYear() + 1];
  const all: Election[] = [];
  for (const y of years) {
    const res = await fetch(`https://en.wikipedia.org/w/api.php?action=parse&format=json&prop=wikitext&formatversion=2&page=${y}_national_electoral_calendar`, { headers: WIKI, signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (!res?.ok) continue;
    all.push(...parseCalendar(((await res.json()) as { parse?: { wikitext?: string } }).parse?.wikitext ?? "", y));
  }
  if (!all.length) throw new Error("no calendar answered");
  return { elections: all, years, source: "Wikipedia, national electoral calendars" };
}

/* ============================================================== owners */

/** The site a feed belongs to: the feed's host without the feed-serving prefix. */
export const siteOf = (feed: string): string | null => {
  try {
    return new URL(feed).hostname.toLowerCase().replace(/^(?:www|feeds?|rss\d*|moxie|api)\./, "");
  } catch {
    return null;
  }
};

/**
 * Who owns each of a country's newsrooms, from Wikidata: the record whose
 * official website is the outlet's own site, and that record's owner or
 * parent organisation. Matched on the website address only, never on a
 * name, so a label is either the record's or absent.
 */
export async function owners(outlets: { id: string; name: string; url: string }[]) {
  const hosts = new Map<string, string[]>();
  for (const o of outlets) {
    const h = siteOf(o.url);
    if (h) hosts.set(h, [...(hosts.get(h) ?? []), o.id]);
  }
  if (!hosts.size) return { owners: {}, source: "Wikidata" };
  const values = [...hosts.keys()].flatMap((h) => [`https://www.${h}/`, `https://${h}/`, `https://www.${h}`, `https://${h}`, `http://www.${h}/`, `http://${h}/`]).map((u) => `<${u}>`).join(" ");
  const q = `SELECT ?site ?ownerLabel ?parentLabel WHERE { VALUES ?site { ${values} } ?item wdt:P856 ?site. OPTIONAL { ?item wdt:P127 ?owner } OPTIONAL { ?item wdt:P749 ?parent } SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } LIMIT 400`;
  const res = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { headers: { "user-agent": WIKI["user-agent"], accept: "application/sparql-results+json" }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`wikidata ${res.status}`);
  const d = (await res.json()) as { results?: { bindings?: { site?: { value: string }; ownerLabel?: { value: string }; parentLabel?: { value: string } }[] } };
  const found = new Map<string, Set<string>>();
  for (const b of d.results?.bindings ?? []) {
    const h = siteOf(b.site?.value ?? "");
    if (!h) continue;
    for (const name of [b.ownerLabel?.value, b.parentLabel?.value]) if (name && !/^Q\d+$/.test(name)) found.set(h, (found.get(h) ?? new Set()).add(name));
  }
  const out: Record<string, string[]> = {};
  const nameOf = new Map(outlets.map((o) => [o.id, o.name.toLowerCase()]));
  for (const [h, ids] of hosts)
    for (const id of ids) {
      // a record that names the outlet as its own owner says nothing
      const list = [...(found.get(h) ?? [])].filter((n) => n.toLowerCase() !== nameOf.get(id)).slice(0, 3);
      if (list.length) out[id] = list;
    }
  return { owners: out, source: "Wikidata" };
}
