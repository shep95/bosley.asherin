import type { APIRoute } from "astro";
import { isAdmin } from "../../lib/server/env";
import { fail, json, readJson } from "../../lib/server/http";
import { allCommentPaths, blocklist, readComment, setBlocklist } from "../../lib/server/moderation";

/**
 * The owner's moderation desk (used by /admin), all behind BOSLEY_ADMIN_KEY:
 *   GET  ?view=queue        the newest 200 comments on every post, full records
 *   GET  ?view=export       every comment, for the weekly backup
 *   GET  ?view=blocklist    the word blocklist
 *   POST {words: [...]}     replace the blocklist
 * Removing comments uses DELETE /api/comments with the same key.
 */
export const prerender = false;

export const GET: APIRoute = async ({ request, url }) => {
  if (!isAdmin(request.headers.get("authorization"))) return fail(401, "admin only");
  const view = url.searchParams.get("view") ?? "queue";
  if (view === "blocklist") return json({ ok: true, words: await blocklist() });
  const paths = await allCommentPaths();
  const pick = view === "export" ? paths : paths.slice(-200).reverse();
  const out: unknown[] = [];
  for (let i = 0; i < pick.length; i += 25) out.push(...(await Promise.all(pick.slice(i, i + 25).map(readComment))).filter(Boolean));
  return json({ ok: true, count: out.length, comments: out }, 200, view === "export" ? { "content-disposition": `attachment; filename="bosley-comments-${new Date().toISOString().slice(0, 10)}.json"` } : {});
};

export const POST: APIRoute = async ({ request }) => {
  if (!isAdmin(request.headers.get("authorization"))) return fail(401, "admin only");
  const body = (await readJson(request, 64 * 1024).catch(() => null)) as { words?: unknown } | null;
  if (!body || !Array.isArray(body.words)) return fail(400, "words: a list of strings");
  return json({ ok: true, words: await setBlocklist(body.words.map(String)) });
};
