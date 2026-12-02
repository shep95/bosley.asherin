import type { APIRoute } from "astro";
import { face } from "../../desk/server/people";
import { fail } from "../../lib/server/http";

/**
 * GET /api/face?p=<person id>
 * A founder's photograph (Wikimedia Commons), relayed so a reader's browser
 * contacts no one but this site. Only people on the founders list can be
 * asked for; never an open proxy. The same picture for every reader, so the
 * cdn keeps it for a day.
 */
export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const id = url.searchParams.get("p") ?? "";
  if (!/^[a-z0-9-]{2,80}$/.test(id)) return fail(400, "id");
  const body = await face(id).catch(() => null);
  if (!body) return fail(404, "no photograph");
  return new Response(body, {
    headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600", "vercel-cdn-cache-control": "max-age=86400, stale-while-revalidate=604800", "cross-origin-resource-policy": "same-origin", "x-robots-tag": "noindex" },
  });
};
