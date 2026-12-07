import { get, list, put } from "@vercel/blob";

/**
 * The owner's word blocklist for comments, kept as one small file in the
 * blob store (moderation/blocklist.json). A comment containing a listed word
 * or phrase (case-insensitive, whole words) is refused before it is stored.
 */
const env = (k: string) => process.env[k]?.trim() || undefined;
const opts = () => { const token = env("BLOB_READ_WRITE_TOKEN"); return token ? { token, access: (env("BLOB_ACCESS") === "public" ? "public" : "private") as "public" | "private" } : null; };
let cache: { at: number; words: string[] } | null = null;
let memory: string[] = [];

export async function blocklist(): Promise<string[]> {
  if (cache && Date.now() - cache.at < 60_000) return cache.words;
  const o = opts();
  if (!o) return memory;
  const res = await get("moderation/blocklist.json", { token: o.token, access: o.access, useCache: false }).catch(() => null);
  let words: string[] = [];
  if (res && res.statusCode === 200) {
    try { words = (JSON.parse(await new Response(res.stream).text()) as { words?: string[] }).words ?? []; } catch { /* keep empty */ }
  }
  cache = { at: Date.now(), words };
  return words;
}

export async function setBlocklist(words: string[]): Promise<string[]> {
  const clean = [...new Set(words.map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 2 && w.length <= 60))].slice(0, 500);
  const o = opts();
  if (o) await put("moderation/blocklist.json", JSON.stringify({ words: clean }), { token: o.token, access: o.access, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true });
  else memory = clean;
  cache = { at: Date.now(), words: clean };
  return clean;
}

export const blocked = (text: string, words: string[]) => {
  const t = text.toLowerCase();
  return words.find((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "u").test(t)) ?? null;
};

/** Every comment path in the store, newest last (for the admin queue and the weekly backup). */
export async function allCommentPaths(): Promise<string[]> {
  const o = opts();
  if (!o) return [];
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ token: o.token, prefix: "comments/", limit: 1000, ...(cursor ? { cursor } : {}) });
    for (const b of page.blobs) out.push(b.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor && out.length < 50_000);
  return out.sort((a, b) => a.split("/").pop()!.localeCompare(b.split("/").pop()!));
}

export async function readComment(path: string): Promise<unknown | null> {
  const o = opts();
  if (!o) return null;
  const res = await get(path, { token: o.token, access: o.access, useCache: false }).catch(() => null);
  if (!res || res.statusCode !== 200) return null;
  try { return JSON.parse(await new Response(res.stream).text()); } catch { return null; }
}
