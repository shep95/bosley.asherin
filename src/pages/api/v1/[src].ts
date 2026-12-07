import type { APIRoute } from "astro";
import { GET as feed } from "../feed";
import { SOURCES } from "../../../desk/sources";
import { allow, visitorKey } from "../../../lib/server/ratelimit";
import { json } from "../../../lib/server/http";

/**
 * GET /api/v1/<source>[?…]  — the desk's cleaned data, for anyone.
 *
 * The same answers the desk itself reads, from the same caches, as JSON with
 * open CORS: researchers and newsrooms can build on them. Only the sources
 * whose answers are the same for every reader are offered (no reader-made
 * fetches like `read` or `gov?host=`). 60 requests a minute per visitor,
 * counted in memory under a salted hash, nothing stored. Docs: /methodology#api.
 */
export const prerender = false;

const OPEN = new Set(["crypto", "chain", "defi", "fx", "macro", "tech", "banks", "wealth", "living", "pulse", "stories", "founders", "elections", "streams", "quakes", "news", "chart"]);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET", "x-api-version": "1" };

export const GET: APIRoute = async (ctx) => {
  const src = ctx.params.src ?? "";
  if (!OPEN.has(src) || !Object.hasOwn(SOURCES, src)) {
    return json({ ok: false, error: "unknown or closed source", open: [...OPEN].sort() }, 404, CORS);
  }
  const gate = allow(`api:${visitorKey(ctx.clientAddress)}`, 60, 60_000);
  if (!gate.ok) return json({ ok: false, error: "slow down: 60 requests a minute" }, 429, { ...CORS, "retry-after": String(gate.retryAfter) });
  const inner = new URL(ctx.url);
  inner.pathname = "/api/feed";
  inner.searchParams.set("src", src);
  const res = await feed({ ...ctx, clientAddress: `api:${ctx.clientAddress}`, url: inner, request: new Request(inner, { headers: ctx.request.headers }) } as Parameters<APIRoute>[0]);
  // fresh headers: only the type, the CORS grant and a short browser cache. nothing here is shared-cached
  // at the CDN (see scripts/check-dist.mjs); the relay's own memory serves repeats
  const headers = new Headers({ "content-type": res.headers.get("content-type") ?? "application/json; charset=utf-8", "cache-control": "public, max-age=30", ...CORS });
  const retry = res.headers.get("retry-after");
  if (retry) headers.set("retry-after", retry);
  return new Response(res.body, { status: res.status, headers });
};
