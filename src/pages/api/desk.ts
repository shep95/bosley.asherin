import type { APIRoute } from "astro";
import { createHash, randomBytes } from "node:crypto";
import { postStore } from "../../lib/server/env";
import { fail, json, sameOrigin } from "../../lib/server/http";
import { allow } from "../../lib/server/ratelimit";
import { compose, DESK_NAME, due } from "../../lib/server/desk-notes";
import type { StoredPost } from "../../lib/server/visitor-posts";
import { saveSnap, stalest } from "../../lib/server/snapshots";
import { dnsSnap, hostSnap, infraDns, infraMap } from "../../desk/server/infra";
import { COUNTRIES } from "../../desk/catalog";

/** the order the desk maps the world in: the largest economies and populations first, then everyone else */
const FIRST = "US CN IN BR RU JP DE GB FR IT CA AU KR ID MX TR SA AR ZA NG EG PK BD VN PH ET IR TH KE UA PL ES NL CH SE NO IL AE QA SG MY CO CL PE VE DZ MA GH TZ UG IQ KZ UZ NZ IE PT GR BE AT DK FI CZ RO HU".split(" ");
const ORDER = [...FIRST, ...COUNTRIES.map((c) => c.iso2).filter((c) => !FIRST.includes(c))];

/** with no note due, the nudge maps the one nation most in need of a fresh read instead */
async function crawl(): Promise<string | null> {
  const next = await stalest(ORDER).catch(() => null);
  if (!next) return null;
  const work = next.kind === "host"
    ? infraMap(next.iso2).then((m) => saveSnap("host", next.iso2, hostSnap(m)))
    : infraDns(next.iso2).then((d) => saveSnap("dns", next.iso2, dnsSnap(d)));
  const ok = await Promise.race([work.then(() => true, () => false), new Promise<boolean>((r) => setTimeout(() => r(false), 26_000))]);
  // a nation with nothing on record still gets an empty mark, so the crawl moves on instead of retrying it forever
  if (!ok && next.kind === "host") await saveSnap("host", next.iso2, { country: next.iso2, at: new Date().toISOString(), gov: 0, govPlaced: 0, govAbroad: 0, companies: 0, operators: [] });
  if (!ok && next.kind === "dns") await saveSnap("dns", next.iso2, { country: next.iso2, at: new Date().toISOString(), zones: 0, govZones: 0, dns: [], mail: [] });
  return `${next.kind}:${next.iso2}${ok ? "" : " (nothing on record)"}`;
}

export const prerender = false;

const tried = new Set<string>();
let busy = false;

/**
 * a nudge, sent by the writing page when it opens: if one of the desk's
 * writers has a note due and unwritten, write it. takes no input, so there is
 * nothing for a caller to steer; the schedule comes from the date alone and a
 * note's name is fixed by its slot, so asking twice writes nothing twice.
 */
export const POST: APIRoute = async ({ request }) => {
  if (!sameOrigin(request)) return fail(403, "not from here.");
  const store = postStore();
  if (!store || busy || !allow("desk-nudge", 12, 5 * 60 * 1000).ok) return json({ wrote: null }, 200, { "cache-control": "no-store" });
  busy = true;
  try {
    const have = new Set((await store.latest(60)).map((p) => p.id));
    const slot = due(Date.now(), have).find((s) => !tried.has(s.id));
    if (!slot) return json({ wrote: null, mapped: await crawl() }, 200, { "cache-control": "no-store" });
    tried.add(slot.id);
    const note = await Promise.race([compose(slot), new Promise<null>((r) => setTimeout(() => r(null), 25_000))]);
    if (!note) return json({ wrote: null }, 200, { "cache-control": "no-store" });
    const p: StoredPost = {
      v: 1, id: slot.id, title: note.title.slice(0, 120), text: note.text.slice(0, 5000), name: DESK_NAME, tag: null, pub: null, sig: null,
      at: new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString(),
      del: createHash("sha256").update(randomBytes(24)).digest("hex"),
      desk: slot.beat,
    };
    await store.add(p).catch(() => {});
    return json({ wrote: slot.id }, 200, { "cache-control": "no-store" });
  } catch {
    return json({ wrote: null }, 200, { "cache-control": "no-store" });
  } finally {
    busy = false;
  }
};
