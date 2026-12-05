import { get, list, put } from "@vercel/blob";
import type { DnsSnap, HostSnap } from "../../desk/server/infra";

/**
 * What the infra desk last measured for each nation, one small file each in
 * the blob store (`infra/host/KE.json`, `infra/dns/KE.json`). The world view
 * is built from these, and the desk keeps them fresh a nation at a time.
 */
const env = (k: string) => (process.env[k]?.trim() || undefined);
const opts = () => { const token = env("BLOB_READ_WRITE_TOKEN"); return token ? { token, access: (env("BLOB_ACCESS") === "public" ? "public" : "private") as "public" | "private" } : null; };
type Kind = "host" | "dns";

export async function saveSnap(kind: Kind, iso2: string, body: HostSnap | DnsSnap): Promise<void> {
  const o = opts();
  if (!o) return;
  await put(`infra/${kind}/${iso2}.json`, JSON.stringify(body), { token: o.token, access: o.access, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true }).catch(() => {});
}

export async function listSnaps(kind: Kind): Promise<{ iso2: string; at: number; path: string }[]> {
  const o = opts();
  if (!o) return [];
  const out: { iso2: string; at: number; path: string }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ token: o.token, prefix: `infra/${kind}/`, limit: 1000, ...(cursor ? { cursor } : {}) });
    for (const b of page.blobs) { const m = b.pathname.match(/\/([A-Z]{2})\.json$/); if (m) out.push({ iso2: m[1]!, at: new Date(b.uploadedAt).getTime(), path: b.pathname }); }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out;
}

async function read<T>(path: string): Promise<T | null> {
  const o = opts();
  if (!o) return null;
  const res = await get(path, { token: o.token, access: o.access, useCache: false }).catch(() => null);
  if (!res || res.statusCode !== 200) return null;
  try { return JSON.parse(await new Response(res.stream).text()) as T; } catch { return null; }
}

export async function readAll<T>(kind: Kind): Promise<T[]> {
  const files = await listSnaps(kind);
  const out: T[] = [];
  for (let i = 0; i < files.length; i += 24) out.push(...(await Promise.all(files.slice(i, i + 24).map((f) => read<T>(f.path)))).filter((x): x is Awaited<T> => x !== null) as T[]);
  return out;
}

/** the nation most in need of a fresh read: never mapped first, then the oldest; nothing younger than three days */
export async function stalest(all: string[]): Promise<{ iso2: string; kind: Kind } | null> {
  const [h, d] = await Promise.all([listSnaps("host"), listSnaps("dns")]);
  const hostAt = new Map(h.map((x) => [x.iso2, x.at]));
  const dnsAt = new Map(d.map((x) => [x.iso2, x.at]));
  const fresh = Date.now() - 3 * 86_400_000;
  const missingHost = all.find((c) => !hostAt.has(c));
  if (missingHost) return { iso2: missingHost, kind: "host" };
  const missingDns = all.find((c) => !dnsAt.has(c));
  if (missingDns) return { iso2: missingDns, kind: "dns" };
  const oldest = [...h.map((x) => ({ iso2: x.iso2, at: x.at, kind: "host" as const })), ...d.map((x) => ({ iso2: x.iso2, at: x.at, kind: "dns" as const }))].sort((a, b) => a.at - b.at)[0];
  return oldest && oldest.at < fresh ? { iso2: oldest.iso2, kind: oldest.kind } : null;
}
