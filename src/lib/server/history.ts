import { get, list, put } from "@vercel/blob";

/**
 * A short memory for the desk, kept in the same blob store as the infra
 * snapshots: small aggregate files only (how many headlines named each
 * country today, which sources answered each hour). Nothing about any reader
 * is ever written. Without a blob token (local development) every call is a
 * quiet no-op and the desk works exactly as before, just without "usual".
 *
 *   history/<name>/<yyyy-mm-dd>.json      one file a day, overwritten through the day
 *   history/<name>/<yyyy-mm-ddThh>.json   one file an hour, for /status
 */
const env = (k: string) => process.env[k]?.trim() || undefined;
const opts = () => {
  const token = env("BLOB_READ_WRITE_TOKEN");
  return token ? { token, access: (env("BLOB_ACCESS") === "public" ? "public" : "private") as "public" | "private" } : null;
};

export const dayKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
export const hourKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 13);

/** writes are throttled per instance: one per name per `every` ms */
const lastWrite = new Map<string, number>();

export async function remember(name: string, key: string, body: unknown, every = 15 * 60_000): Promise<void> {
  const o = opts();
  if (!o) return;
  const id = `${name}/${key}`;
  if (Date.now() - (lastWrite.get(id) ?? 0) < every) return;
  lastWrite.set(id, Date.now());
  await put(`history/${id}.json`, JSON.stringify(body), { token: o.token, access: o.access, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true }).catch(() => {});
}

const recallCache = new Map<string, { at: number; value: unknown }>();

/** The newest `n` files under history/<name>/, oldest first, each with its key. Cached ten minutes. */
export async function recall<T>(name: string, n: number): Promise<{ key: string; body: T }[]> {
  const o = opts();
  if (!o) return [];
  const id = `${name}:${n}`;
  const hit = recallCache.get(id);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.value as { key: string; body: T }[];
  const files: { key: string; path: string }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ token: o.token, prefix: `history/${name}/`, limit: 1000, ...(cursor ? { cursor } : {}) }).catch(() => null);
    if (!page) break;
    for (const b of page.blobs) {
      const m = b.pathname.match(/\/([^/]+)\.json$/);
      if (m) files.push({ key: m[1]!, path: b.pathname });
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  const newest = files.sort((a, b) => a.key.localeCompare(b.key)).slice(-n);
  const out = (
    await Promise.all(
      newest.map(async (f) => {
        const res = await get(f.path, { token: o.token, access: o.access, useCache: false }).catch(() => null);
        if (!res || res.statusCode !== 200) return null;
        try {
          return { key: f.key, body: JSON.parse(await new Response(res.stream).text()) as T };
        } catch {
          return null;
        }
      }),
    )
  ).filter((x): x is { key: string; body: T } => x !== null);
  recallCache.set(id, { at: Date.now(), value: out });
  return out;
}

/**
 * How unusual today's count is for each key: today's figure against the mean
 * of the same figure on the days before (days with none count as zero).
 * Returns null where there are fewer than three earlier days to compare with.
 */
export function surprise(today: Map<string, number>, before: Map<string, number>[]): Map<string, { usual: number; times: number } | null> {
  const out = new Map<string, { usual: number; times: number } | null>();
  for (const [k, v] of today) {
    if (before.length < 3) {
      out.set(k, null);
      continue;
    }
    const usual = before.reduce((s, m) => s + (m.get(k) ?? 0), 0) / before.length;
    // a floor of one headline a day, so a country going from 0 to 2 reads as 2×, not infinite
    out.set(k, { usual, times: v / Math.max(1, usual) });
  }
  return out;
}
