import type { APIRoute } from "astro";
import { thumb } from "../../desk/server/feed-sources";
import { fail } from "../../lib/server/http";

/**
 * GET /api/thumb?v=<11-character video id>
 * A live stream's preview frame, relayed from YouTube's image host so the
 * reader's browser never contacts YouTube until they choose to watch. Only
 * that one host, only a well-formed id: never an open proxy.
 */
export const prerender = false;

const memo = new Map<string, { at: number; body: ArrayBuffer }>();

export const GET: APIRoute = async ({ url }) => {
  const id = url.searchParams.get("v") ?? "";
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return fail(400, "id");
  let hit = memo.get(id);
  if (!hit || Date.now() - hit.at > 300_000) {
    try {
      hit = { at: Date.now(), body: await thumb(id) };
    } catch {
      return fail(502, "upstream");
    }
    memo.set(id, hit);
    if (memo.size > 200) memo.delete(memo.keys().next().value!);
  }
  return new Response(hit.body, {
    headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=300", "cross-origin-resource-policy": "same-origin", "x-robots-tag": "noindex" },
  });
};
