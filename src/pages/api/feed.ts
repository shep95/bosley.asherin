import type { APIRoute } from "astro";
import { WIRES, quakes, banks, chain, crypto, defi, fx, counter, living, streams, macro, outlets, pubcheck, probe, search, stories, tech, wealth, wire } from "../../desk/server/feed-sources";
import { OUTLETS } from "../../desk/outlets";
import { chartcheck, countryChart, dayRecord, globalChart, health, pulse } from "../../desk/server/markets";
import { GLOBAL, INDEXES } from "../../desk/markets";
import { elections, founders, owners } from "../../desk/server/people";
import { airlines, airports, coachCities, coaches, cruises, flights } from "../../desk/server/travel";
import { countryByIso } from "../../desk/catalog";
import { answerOf, fetchPage, read, safeUrl } from "../../lib/server/reader";
import { govInfra, govPages, govSites, whales } from "../../desk/server/watch";
import { dnsSnap, hostSnap, infraDns, infraMap, worldView, type DnsSnap, type HostSnap } from "../../desk/server/infra";
import { companyEntity, networkEntity } from "../../desk/server/entity";
import { readAll, saveSnap } from "../../lib/server/snapshots";
import { govCountryOf } from "../../desk/gov";
import { COUNTRIES } from "../../desk/catalog";
import { SOURCES, UPKEEP } from "../../desk/sources";
import { NoData, fail, json } from "../../lib/server/http";
import { marketsById, predictions } from "../../desk/server/predict";
import { isSymbol, quotes, symbols } from "../../desk/server/quotes";
import { CATEGORIES } from "../../desk/predict";
import { allow, visitorKey } from "../../lib/server/ratelimit";

/**
 * GET /api/feed?src=<source>[&wire=…][&q=…][&sc=…][&w=1d]
 *
 * The Global Desk's relay to first-party sources (see src/desk/server/feed-sources.ts):
 * publishers' and institutions' own feeds, the ECB, the World Bank, the BIS,
 * Coinbase Exchange, public Bitcoin and Ethereum nodes, and the GDELT index.
 * No API keys. Browsers can't read most of those directly (no CORS), so this
 * fetches them unchanged and normalises the shape.
 *
 * Caching, in three layers, so a crowd of any size costs one upstream read:
 *  1. vercel's cdn keeps each answer for the source's window and serves it
 *     to everyone, refreshing in the background (stale-while-revalidate),
 *     so readers never wait on an upstream and the function runs about once
 *     per answer per region, not once per reader;
 *  2. each function instance keeps answers in memory and shares one
 *     in-flight upstream call among everyone asking at once;
 *  3. each publisher feed is read at most once per two minutes.
 * Only this route is shared-cached: its answers are the same for every
 * reader and carry nothing personal. The writing routes (challenge, posts,
 * comments) stay no-store; a shared cache there once served one route's
 * answer for another (see scripts/check-dist.mjs).
 */
export const prerender = false;

const TTL: Record<string, number> = Object.fromEntries(Object.entries({ ...SOURCES, ...UPKEEP }).map(([k, v]) => [k, v.ttl]));
const WINDOWS = new Set(["1h", "12h", "1d", "2d", "7d"]);
const memo = new Map<string, { at: number; body: unknown }>();
/** failed upstream reads per source since this server instance started, for /status (in memory only) */
const failures = new Map<string, number>();
const started = new Date().toISOString();
const inflight = new Map<string, Promise<unknown>>();

/**
 * One answer per key for its window, one upstream call however many readers
 * ask at once. When an upstream fails, the last good answer is served for up
 * to a day (marked with the time it was read) instead of an error.
 */
async function cached(key: string, ttl: number, load: () => Promise<unknown>): Promise<{ at: number; body: unknown; stale?: boolean }> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttl * 1000) return hit;
  let running = inflight.get(key);
  if (!running) {
    running = load()
      .then((body) => {
        memo.delete(key);
        memo.set(key, { at: Date.now(), body });
        // forget the least recently written answer, never the one just stored
        if (memo.size > 400) memo.delete(memo.keys().next().value!);
        return body;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, running);
  }
  try {
    await running;
    return memo.get(key)!;
  } catch (e) {
    // the upstream failed: serve the last good answer, and say that it is one
    if (hit && Date.now() - hit.at < 86_400_000) return { ...hit, stale: true };
    throw e;
  }
}

export const GET: APIRoute = async (ctx) => {
  const { url } = ctx;
  // a desk opens with a dozen questions and polls a few: 600 a minute per visitor is far above any reader,
  // and stops a loop from running up the bill or getting the relay blocked upstream (salted hash, memory only).
  // a request with no address (only possible off the platform, e.g. in tests) cannot be told apart, so is not limited
  let address: string | undefined;
  try { address = ctx.clientAddress; } catch { address = undefined; }
  if (address) {
    const gate = allow(`feed:${visitorKey(address)}`, 600, 60_000);
    if (!gate.ok) return json({ ok: false, error: "slow down" }, 429, { "retry-after": String(gate.retryAfter), "cache-control": "no-store" });
  }
  const src = url.searchParams.get("src") ?? "";
  const ttl = TTL[src];
  if (!ttl) return fail(400, "unknown source");

  let key = src;
  let load: () => Promise<unknown>;
  switch (src) {
    case "news": {
      const w = url.searchParams.get("wire");
      if (w) {
        if (!WIRES[w]) return fail(400, "unknown wire");
        key = `news:wire:${w}`;
        load = () => wire(w);
        break;
      }
      const q = (url.searchParams.get("q") ?? "")
        .replace(/[^\p{L}\p{N}\s"'().,&:\-–]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 400);
      const sc = (url.searchParams.get("sc") ?? "").toLowerCase().replace(/[^a-z]/g, "").slice(0, 40);
      if (q.length < 3 && !sc) return fail(400, "query");
      const win = url.searchParams.get("w") ?? "2d";
      const span = WINDOWS.has(win) ? win : "2d";
      key = `news:q:${q}:${sc}:${span}`;
      load = () => search(q, sc, span);
      break;
    }
    case "outlets": {
      const country = (url.searchParams.get("country") ?? "").toUpperCase();
      if (!/^[A-Z]{2}$/.test(country)) return fail(400, "country");
      const known = new Set((OUTLETS[country] ?? []).map((x) => x.id));
      const ids = (url.searchParams.get("pubs") ?? "").split(",").filter((id) => known.has(id)).sort();
      const place = (url.searchParams.get("place") ?? "").replace(/[^\p{L}\p{N}\s.,'’\-]/gu, "").trim().slice(0, 60);
      const name = (url.searchParams.get("name") ?? "").replace(/[^\p{L}\s.,'’\-]/gu, "").trim().slice(0, 60);
      key = `outlets:${country}:${ids.join(",")}:${place.toLowerCase()}`;
      load = () => outlets(country, ids, place, name);
      break;
    }
    case "counter": {
      const country = (url.searchParams.get("country") ?? "").toUpperCase();
      if (!OUTLETS[country]?.length) return fail(400, "country");
      const q = (url.searchParams.get("q") ?? "").replace(/[^\p{L}\p{N}\s"'’().,&:\-–]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 300);
      if (q.length < 8) return fail(400, "query");
      key = `counter:${country}:${q.toLowerCase()}`;
      load = () => counter(country, q);
      break;
    }
    case "streams": load = streams; break;
    case "pubcheck": {
      const part = Math.max(0, Math.min(20, Number(url.searchParams.get("part") ?? 0) || 0));
      key = `pubcheck:${part}`;
      load = () => pubcheck(part);
      break;
    }
    case "probe": load = probe; break;
    case "chartcheck": load = chartcheck; break;
    case "pulse": load = pulse; break;
    case "stories": load = stories; break;
    case "founders": load = founders; break;
    case "elections": load = elections; break;
    case "owners": {
      const country = (url.searchParams.get("country") ?? "").toUpperCase();
      const list = OUTLETS[country];
      if (!list?.length) return fail(400, "country");
      key = `owners:${country}`;
      load = () => owners(list);
      break;
    }
    case "travel": {
      const kind = url.searchParams.get("kind") ?? "";
      const from = url.searchParams.get("from") ?? "";
      if (kind === "airports") { key = "travel:airports"; load = airports; break; }
      if (kind === "cruises") { key = "travel:cruises"; load = cruises; break; }
      if (kind === "flights") {
        if (!/^[A-Z]{3}$/.test(from)) return fail(400, "airport");
        key = `travel:flights:${from}`;
        load = () => flights(from);
        break;
      }
      if (kind === "coaches") {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(from)) return fail(400, "city");
        key = `travel:coaches:${from}`;
        load = () => coaches(from);
        break;
      }
      if (kind === "cities") {
        const q = (url.searchParams.get("q") ?? "").replace(/[^\p{L}\s.'’\-]/gu, "").trim().toLowerCase().slice(0, 40);
        if (q.length < 2) return fail(400, "query");
        key = `travel:cities:${q}`;
        load = () => coachCities(q);
        break;
      }
      if (kind === "airlines") {
        const country = (url.searchParams.get("country") ?? "").toUpperCase();
        if (!countryByIso.has(country)) return fail(400, "country");
        key = `travel:airlines:${country}`;
        load = () => airlines(country);
        break;
      }
      return fail(400, "kind");
    }
    case "read": {
      const u = safeUrl((url.searchParams.get("u") ?? "").slice(0, 800));
      if (!u) return fail(400, "address");
      key = `read:${u.href}`;
      load = () => read(u.href);
      break;
    }
    case "whales": load = whales; break;
    case "gov": {
      const host = (url.searchParams.get("host") ?? "").toLowerCase();
      if (host) {
        // only a host under some nation's government ending may be asked about: never an open fetcher
        if (!/^[a-z0-9.-]{4,120}$/.test(host) || !govCountryOf(host, COUNTRIES.map((c) => c.iso2)) || !safeUrl(`https://${host}/`)) return fail(400, "host");
        key = `gov:host:${host}`;
        load = async () => {
          // a site that hangs must not hang the answer: each half gets seven seconds, then is reported as unanswered
          const within = <T,>(p: Promise<T>, otherwise: T) => Promise.race([p.catch(() => otherwise), new Promise<T>((r) => setTimeout(() => r(otherwise), 7000))]);
          const slow = { host, pages: [], dated: false, from: null, note: "This site did not answer in time, so its changed pages cannot be listed right now." };
          const [pages, infra] = await Promise.all([
            within(govPages(host, async (u) => {
              const safe = safeUrl(u);
              if (!safe) throw new Error("address");
              return (await fetchPage(safe, "application/xml,text/xml,*/*;q=0.5", /xml|text\/plain/)).html;
            }), slow),
            within(govInfra(host, async (u) => {
              const safe = safeUrl(u);
              if (!safe) throw new Error("address");
              return answerOf(safe);
            }), null),
          ]);
          return { ...pages, infra };
        };
        break;
      }
      const country = (url.searchParams.get("country") ?? "").toUpperCase();
      if (!countryByIso.has(country)) return fail(400, "country");
      key = `gov:${country}`;
      load = () => govSites(country);
      break;
    }
    case "infra": {
      const country = (url.searchParams.get("country") ?? "").toUpperCase();
      if (!countryByIso.has(country)) return fail(400, "country");
      key = `infra:${country}`;
      // every read is also kept, so the world view grows as nations are opened
      load = async () => { const m = await infraMap(country); await saveSnap("host", country, hostSnap(m)); return m; };
      break;
    }
    case "infradns": {
      const country = (url.searchParams.get("country") ?? "").toUpperCase();
      if (!countryByIso.has(country)) return fail(400, "country");
      key = `infradns:${country}`;
      load = async () => { const d = await infraDns(country); await saveSnap("dns", country, dnsSnap(d)); return d; };
      break;
    }
    case "infraworld":
      key = "infraworld";
      load = async () => {
        const [h, d] = await Promise.all([readAll<HostSnap>("host"), readAll<DnsSnap>("dns")]);
        if (!h.length) throw new NoData("no nation has been mapped yet");
        return worldView(h, d);
      };
      break;
    case "entity": {
      const as = url.searchParams.get("as") ?? "";
      const q = url.searchParams.get("q") ?? "";
      if (/^\d{1,10}$/.test(as)) { key = `entity:as${as}`; load = () => networkEntity(Number(as)); }
      else if (/^Q\d{1,12}$/.test(q)) { key = `entity:${q}`; load = () => companyEntity(q); }
      else return fail(400, "entity");
      break;
    }
    case "health": load = async () => ({ ...(await health()), relay: { since: started, failures: Object.fromEntries(failures) } }); break;
    case "dayrecord": {
      const date = url.searchParams.get("date") ?? "";
      const country = (url.searchParams.get("country") ?? "").toUpperCase();
      const t = Date.parse(`${date}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(t) || t > Date.now() || t < Date.now() - 800 * 86_400_000) return fail(400, "date");
      if (country && !countryByIso.has(country)) return fail(400, "country");
      key = `dayrecord:${date}:${country}`;
      load = () => dayRecord(date, country);
      break;
    }
    case "chart": {
      const id = (url.searchParams.get("id") ?? "").toLowerCase();
      if (id) {
        if (!Object.hasOwn(GLOBAL, id)) return fail(400, "benchmark");
        key = `chart:g:${id}`;
        load = () => globalChart(id);
        break;
      }
      const country = (url.searchParams.get("country") ?? "").toUpperCase();
      const kind = url.searchParams.get("kind") === "fx" ? "fx" : "index";
      if (!countryByIso.has(country) && country !== "HK") return fail(400, "country");
      if (kind === "index" && !Object.hasOwn(INDEXES, country)) return fail(404, "no public stock index for this country");
      key = `chart:${kind}:${country}`;
      load = () => countryChart(country, kind);
      break;
    }
    case "crypto": load = crypto; break;
    case "chain": load = chain; break;
    case "defi": load = defi; break;
    case "fx": load = fx; break;
    case "macro": load = macro; break;
    case "tech": load = tech; break;
    case "banks": load = banks; break;
    case "wealth": load = wealth; break;
    case "living": load = living; break;
    case "quakes": load = quakes; break;
    case "predictions": {
      const p = url.searchParams;
      const q = (p.get("q") ?? "").replace(/[^\p{L}\p{N}\s'’.&\-]/gu, " ").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 80);
      const cat = (CATEGORIES as readonly string[]).includes(p.get("cat") ?? "") ? p.get("cat")! : "";
      const venue = ["polymarket", "kalshi", "manifold"].includes(p.get("venue") ?? "") ? p.get("venue")! : "";
      const sort = p.get("sort") === "move" ? "move" : p.get("sort") === "ends" ? "ends" : "vol";
      const small = p.get("small") === "1";
      const offset = Math.max(0, Math.min(20_000, Math.floor(Number(p.get("offset") ?? 0) || 0)));
      const limit = Math.max(1, Math.min(100, Math.floor(Number(p.get("limit") ?? 40) || 40)));
      // story terms: a few words or names, each matched in full against the question
      const terms = (p.get("for") ?? "").split(",").map((t) => t.replace(/[^\p{L}\p{N}\s'’.\-]/gu, " ").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 40)).filter((t) => t.length >= 3).slice(0, 16).sort();
      key = `predictions:${q}:${cat}:${venue}:${sort}:${small ? 1 : 0}:${offset}:${limit}:${terms.join(",")}`;
      load = () => predictions({ q, cat, venue, sort, small, offset, limit, terms });
      break;
    }
    case "market": {
      const ids = [...new Set((url.searchParams.get("ids") ?? "").split(",").filter((id) => /^(poly:\d{1,12}|kalshi:[A-Z0-9][A-Z0-9.\-]{1,80}|mani:[A-Za-z0-9]{4,40})$/.test(id)))].sort().slice(0, 40);
      if (!ids.length) return fail(400, "ids");
      key = `market:${ids.join(",")}`;
      load = () => marketsById(ids);
      break;
    }
    case "symbols": {
      const q = (url.searchParams.get("q") ?? "").replace(/[^\p{L}\p{N}\s.&'\-^=]/gu, " ").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 40);
      if (q.length < 1) return fail(400, "query");
      key = `symbols:${q}`;
      load = () => symbols(q);
      break;
    }
    case "quote": {
      const list = [...new Set((url.searchParams.get("s") ?? "").split(",").map((x) => x.trim().toUpperCase()).filter(isSymbol))].sort().slice(0, 30);
      if (!list.length) return fail(400, "symbols");
      key = `quote:${list.join(",")}`;
      load = () => quotes(list);
      break;
    }
    default: return fail(400, "unknown source");
  }

  try {
    const { at, body, stale } = await cached(key, ttl, load);
    if (stale) failures.set(src, (failures.get(src) ?? 0) + 1);
    const shared = Object.hasOwn(SOURCES, src);
    return json({ ok: true, at: new Date(at).toISOString(), ...(stale ? { stale: true } : {}), data: body }, 200, {
      // a stale answer is kept only briefly, so the next reader gets the fresh one as soon as the source is back
      "cache-control": stale ? "public, max-age=15" : shared ? `public, max-age=${Math.min(ttl, 30)}` : "private, no-store",
      ...(stale && shared ? { "vercel-cdn-cache-control": "max-age=60" } : {}),
      // the cdn's own copy: fresh for the window, then served stale while one request refreshes it
      ...(shared && !stale ? { "vercel-cdn-cache-control": `max-age=${ttl}, stale-while-revalidate=${Math.min(ttl * 20, 86_400)}, stale-if-error=86400` } : {}),
    });
  } catch (e) {
    // "nothing to show" is an answer, not an outage: say so once and let the cdn keep it for a few minutes
    if (e instanceof NoData) {
      const shared = Object.hasOwn(SOURCES, src);
      return json({ ok: false, error: e.message }, 404, shared ? { "cache-control": "public, max-age=60", "vercel-cdn-cache-control": "max-age=300" } : {});
    }
    failures.set(src, (failures.get(src) ?? 0) + 1);
    return json({ ok: false, error: e instanceof Error ? e.message : "upstream" }, 502);
  }
};
