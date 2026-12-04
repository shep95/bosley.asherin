import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * The in-app reader: one article's words, fetched from the publisher's own
 * page when a reader asks for it, with its headline, byline and date. Only
 * what the publisher serves to anyone without signing in: no paywall is
 * worked around, nothing is stored beyond the feed's ordinary short cache,
 * and the original is always one tap away.
 *
 * The address comes from a reader, so it is treated as hostile: https only,
 * no credentials or ports, the host must resolve to a public address (never
 * this machine, a private network or a cloud metadata service), every
 * redirect is checked the same way, and the page is capped in size.
 */
export interface Article {
  url: string;
  site: string;
  title: string;
  byline: string | null;
  published: string | null;
  blocks: { t: "p" | "h" | "q"; text: string }[];
  words: number;
}

const UA = "Mozilla/5.0 (compatible; BosleyReader/1.0; +https://bosley.asherin.com/about)";
const MAX_BYTES = 3_000_000;

/** True for any address that is not on the public internet. */
export function isPrivate(ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a, b] = v4.split(".").map(Number) as [number, number];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  const s = ip.toLowerCase();
  return s === "::" || s === "::1" || s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe8") || s.startsWith("fe9") || s.startsWith("fea") || s.startsWith("feb") || s.startsWith("ff");
}

/** The address as it may be fetched, or null when it may not. */
export function safeUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (isIP(host.replace(/^\[|\]$/g, "")) || !host.includes(".") || /(^|\.)(localhost|local|internal|lan|home|corp)$/.test(host)) return null;
  if (/(^|\.)asherin\.com$|(^|\.)vercel\.app$/.test(host)) return null;
  u.hash = "";
  return u;
}

async function publicHost(host: string) {
  const found = await lookup(host, { all: true });
  if (!found.length || found.some((a) => isPrivate(a.address))) throw new Error("that address is not a public site");
}

/** How a site answers its front door: every redirect on the way, the final status and its response headers. Same address checks as an article. */
export async function answerOf(start: URL): Promise<{ status: number; url: string; hops: string[]; headers: Record<string, string> }> {
  let url = start;
  const hops: string[] = [];
  for (let hop = 0; hop < 5; hop++) {
    await publicHost(url.hostname);
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,*/*;q=0.5" }, redirect: "manual", signal: AbortSignal.timeout(8000) });
    await res.body?.cancel().catch(() => {});
    if (res.status >= 300 && res.status < 400) {
      const next = safeUrl(new URL(res.headers.get("location") ?? "", url).href);
      if (!next) return { status: res.status, url: url.href, hops, headers: {} };
      hops.push(next.href.slice(0, 200));
      url = next;
      continue;
    }
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v.slice(0, 300); });
    return { status: res.status, url: url.href, hops, headers };
  }
  throw new Error("the site redirected too many times");
}

/** A public page's text, fetched under the same rules as an article: checked host, checked redirects, capped size. */
export async function fetchPage(start: URL, accept = "text/html,application/xhtml+xml", kind = /html/): Promise<{ html: string; url: URL }> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    await publicHost(url.hostname);
    const res = await fetch(url, { headers: { "user-agent": UA, accept, "accept-language": "en,*;q=0.5" }, redirect: "manual", signal: AbortSignal.timeout(10_000) });
    if (res.status >= 300 && res.status < 400) {
      const next = safeUrl(new URL(res.headers.get("location") ?? "", url).href);
      if (!next) throw new Error("the page redirected somewhere that cannot be read");
      url = next;
      continue;
    }
    if (!res.ok) throw new Error(`the publisher answered ${res.status}`);
    if (!kind.test(res.headers.get("content-type") ?? "")) throw new Error("that address is not the kind of page asked for");
    const reader = res.body?.getReader();
    if (!reader) throw new Error("the page was empty");
    const parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); break; }
      parts.push(value);
    }
    const charset = (res.headers.get("content-type") ?? "").match(/charset=([\w-]+)/i)?.[1] ?? "utf-8";
    const all = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
    let at = 0;
    for (const p of parts) { all.set(p, at); at += p.byteLength; }
    let html: string;
    try { html = new TextDecoder(charset).decode(all); } catch { html = new TextDecoder().decode(all); }
    return { html, url };
  }
  throw new Error("the page redirected too many times");
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", copy: "©", euro: "€", pound: "£" };
export const plain = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16) || 32))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d) || 32))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENT[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();

const meta = (html: string, ...names: string[]) => {
  for (const n of names) {
    const m = html.match(new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${n}["'][^>]*content=["']([^"']+)["']`, "i")) ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name|itemprop)=["']${n}["']`, "i"));
    if (m?.[1]) return plain(m[1]);
  }
  return null;
};

/** Things that are never the article: scripts, menus, forms, captions, related links. */
const NOISE = /<(script|style|noscript|svg|nav|footer|aside|form|figure|figcaption|iframe|button|select|template|header)\b[\s\S]*?<\/\1>/gi;
const JUNK = /^(advertisement|read more|share this|sign up|subscribe|follow us|related|copyright|all rights reserved|©|photo:|image:|listen to|watch:|recommended)/i;

/** The article out of a page: its paragraphs, subheadings and quotations, in order. */
export function extract(html: string, url: URL): Article {
  const title = meta(html, "og:title", "twitter:title") ?? plain(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "") ?? "";
  const site = meta(html, "og:site_name", "application-name") ?? url.hostname.replace(/^www\./, "");
  const byline = meta(html, "author", "article:author", "byl", "parsely-author");
  const when = meta(html, "article:published_time", "datePublished", "parsely-pub-date", "date");
  const published = when && Number.isFinite(Date.parse(when)) ? new Date(when).toISOString() : null;

  const body = html.replace(/<!--[\s\S]*?-->/g, "").replace(NOISE, " ");
  // the richest <article>, else <main>, else the whole page
  const scopes = [...body.matchAll(/<article\b[\s\S]*?<\/article>/gi)].map((m) => m[0]);
  const mainEl = body.match(/<main\b[\s\S]*?<\/main>/i)?.[0];
  const weight = (s: string) => [...s.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].reduce((n, m) => n + plain(m[1]!).length, 0);
  const scope = [...scopes, mainEl ?? "", body].filter(Boolean).map((s) => ({ s, w: weight(s) })).sort((a, b) => b.w - a.w)[0]!;
  // a page whose article is a fraction of its paragraphs: fall back to the largest scope that holds most of them
  const pick = scopes.length && weight(scopes.sort((a, b) => weight(b) - weight(a))[0]!) > scope.w * 0.5 ? scopes[0]! : scope.s;

  const blocks: Article["blocks"] = [];
  const seen = new Set<string>();
  for (const m of pick.matchAll(/<(p|h2|h3|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const tag = m[1]!.toLowerCase();
    const text = plain(m[2]!);
    if (!text || seen.has(text) || JUNK.test(text)) continue;
    if (tag === "p" && text.length < 30 && !/[.!?…"”]$/.test(text)) continue;
    if (tag !== "p" && (text.length < 4 || text.length > 200)) continue;
    seen.add(text);
    blocks.push({ t: tag === "p" ? "p" : tag === "blockquote" ? "q" : "h", text: text.slice(0, 4000) });
    if (blocks.length >= 220) break;
  }
  // a subheading with nothing under it is page furniture
  while (blocks.length && blocks[blocks.length - 1]!.t === "h") blocks.pop();
  const words = blocks.filter((b) => b.t !== "h").reduce((n, b) => n + b.text.split(/\s+/).length, 0);
  return { url: url.href, site, title: title.slice(0, 300), byline: byline && byline.length < 120 && !/^https?:/.test(byline) ? byline : null, published, blocks, words };
}

export async function read(raw: string): Promise<Article> {
  const start = safeUrl(raw);
  if (!start) throw new Error("that address cannot be read");
  const { html, url } = await fetchPage(start);
  const article = extract(html, url);
  if (article.words < 60) throw new Error("this page keeps its words behind a script or a sign-in, so it can only be read on the publisher's own site");
  return article;
}
