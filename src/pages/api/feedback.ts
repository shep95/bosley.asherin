import type { APIRoute } from "astro";
import { list, get, put } from "@vercel/blob";
import { isAdmin } from "../../lib/server/env";
import { fail, json, readJson, sameOrigin } from "../../lib/server/http";
import { allow, visitorKey } from "../../lib/server/ratelimit";
import { ulid } from "../../lib/server/ulid";

/**
 * "Something wrong here?" from any panel: one anonymous line to the owner.
 * Kept: the page, the panel's title, the kind (wrong / broken / missing
 * source) and up to 280 characters, with the day. Nothing about the sender.
 * Five a visitor per ten minutes (salted hash in memory). GET with the admin
 * key lists the newest 200.
 */
export const prerender = false;
const KINDS = new Set(["wrong", "broken", "missing source", "other"]);
const env = (k: string) => process.env[k]?.trim() || undefined;
const opts = () => { const token = env("BLOB_READ_WRITE_TOKEN"); return token ? { token, access: (env("BLOB_ACCESS") === "public" ? "public" : "private") as "public" | "private" } : null; };
const memory: unknown[] = [];

export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (!sameOrigin(request)) return fail(403, "forbidden");
  if (!allow(`fb:${visitorKey(clientAddress)}`, 5, 600_000).ok) return fail(429, "slow down");
  const body = (await readJson(request, 2048).catch(() => null)) as { page?: unknown; panel?: unknown; kind?: unknown; note?: unknown } | null;
  const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f​-‏‪-‮]/g, " ").trim().slice(0, n);
  const item = { id: ulid(), day: new Date().toISOString().slice(0, 10), page: clean(body?.page, 120), panel: clean(body?.panel, 120), kind: KINDS.has(String(body?.kind)) ? String(body?.kind) : "other", note: clean(body?.note, 280) };
  if (!item.page.startsWith("/")) return fail(400, "page");
  const o = opts();
  if (o) await put(`feedback/${item.day}/${item.id}.json`, JSON.stringify(item), { token: o.token, access: o.access, contentType: "application/json", addRandomSuffix: false });
  else memory.push(item);
  return json({ ok: true });
};

export const GET: APIRoute = async ({ request }) => {
  if (!isAdmin(request.headers.get("authorization"))) return fail(401, "admin only");
  const o = opts();
  if (!o) return json({ ok: true, items: memory.slice(-200).reverse() });
  const paths: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ token: o.token, prefix: "feedback/", limit: 1000, ...(cursor ? { cursor } : {}) });
    for (const b of page.blobs) paths.push(b.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  const newest = paths.sort().slice(-200).reverse();
  const items = (await Promise.all(newest.map(async (p) => {
    const res = await get(p, { token: o.token, access: o.access, useCache: false }).catch(() => null);
    if (!res || res.statusCode !== 200) return null;
    try { return JSON.parse(await new Response(res.stream).text()); } catch { return null; }
  }))).filter(Boolean);
  return json({ ok: true, items });
};
