import type { APIRoute } from "astro";
import { createHash, randomBytes } from "node:crypto";
import { postStore } from "../../lib/server/env";
import { fail, json, sameOrigin } from "../../lib/server/http";
import { allow } from "../../lib/server/ratelimit";
import { compose, DESK_NAME, due } from "../../lib/server/desk-notes";
import type { StoredPost } from "../../lib/server/visitor-posts";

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
  if (!store || busy || !allow("desk-nudge", 6, 5 * 60 * 1000).ok) return json({ wrote: null }, 200, { "cache-control": "no-store" });
  busy = true;
  try {
    const have = new Set((await store.latest(60)).map((p) => p.id));
    const slot = due(Date.now(), have).find((s) => !tried.has(s.id));
    if (!slot) return json({ wrote: null }, 200, { "cache-control": "no-store" });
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
