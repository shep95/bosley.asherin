import type { APIRoute } from "astro";
import { randomBytes } from "node:crypto";
import { DESKS } from "../../desk/desks";
import { isAdmin } from "../../lib/server/env";
import { fail, json, sameOrigin } from "../../lib/server/http";
import { dayKey, recall, remember } from "../../lib/server/history";

/**
 * Which desks are read, and nothing else. POST {desk} from the desk itself
 * (a beacon on open): one number per desk per day goes up by one. No
 * cookie, no address, no identifier, no time finer than the day, no
 * referrer. Each server instance keeps its counts in memory and writes them
 * every few minutes to its own small file (so instances never overwrite
 * each other); GET with the admin key sums the last thirty days.
 */
export const prerender = false;

const KNOWN = new Set(["/", ...DESKS.map((d) => d.to)]);
const INSTANCE = randomBytes(6).toString("hex");
const counts = new Map<string, Record<string, number>>();

export const POST: APIRoute = async ({ request }) => {
  if (!sameOrigin(request)) return fail(403, "forbidden");
  const body = (await request.text().catch(() => "")).slice(0, 200);
  let desk = "";
  try { desk = String((JSON.parse(body) as { desk?: unknown }).desk ?? ""); } catch { /* a beacon with no body */ }
  if (!KNOWN.has(desk)) return new Response(null, { status: 204 });
  const day = dayKey();
  const today = counts.get(day) ?? {};
  today[desk] = (today[desk] ?? 0) + 1;
  counts.set(day, today);
  for (const d of counts.keys()) if (d !== day) counts.delete(d);
  await remember("hits", `${day}-${INSTANCE}`, today, 5 * 60_000);
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
};

export const GET: APIRoute = async ({ request }) => {
  if (!isAdmin(request.headers.get("authorization"))) return fail(401, "admin only");
  const files = await recall<Record<string, number>>("hits", 2000);
  const since = dayKey(Date.now() - 30 * 86_400_000);
  const byDay: Record<string, Record<string, number>> = {};
  const total: Record<string, number> = {};
  for (const f of files) {
    const day = f.key.slice(0, 10);
    if (day < since) continue;
    for (const [desk, n] of Object.entries(f.body)) {
      (byDay[day] ??= {})[desk] = (byDay[day]![desk] ?? 0) + n;
      total[desk] = (total[desk] ?? 0) + n;
    }
  }
  return json({ ok: true, since, total, byDay });
};
