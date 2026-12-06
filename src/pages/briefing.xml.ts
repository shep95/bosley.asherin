import type { APIRoute } from "astro";
import { pulse } from "../desk/server/markets";
import { stories } from "../desk/server/feed-sources";
import { countryByIso } from "../desk/catalog";

/**
 * GET /briefing.xml — the daily briefing as RSS: the world in sixty seconds
 * and the day's most widely carried stories, one item a day. No account and
 * no address needed: any feed reader (or an RSS-to-email service the reader
 * chooses) can follow it. Built from the same sources as the desk; nothing
 * is added. Kept at the CDN for half an hour.
 */
export const prerender = false;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const nameOf = (iso: string) => countryByIso.get(iso)?.name ?? iso;
const pct = (v: number) => `${Math.abs(v * 100).toFixed(2)}%`;

export const GET: APIRoute = async ({ url }) => {
  const [p, s] = await Promise.all([pulse().catch(() => null), stories().catch(() => null)]);
  const day = new Date().toISOString().slice(0, 10);
  const site = url.origin;
  const lines: string[] = [];
  if (p) {
    const top = p.countries.slice(0, 5);
    if (top.length) lines.push(`Across ${p.outlets} newsrooms and ${p.read} headlines, the world is talking most about ${top.map((c) => nameOf(c.iso2)).join(", ")}.`);
    for (const c of top.slice(0, 4)) if (c.top[0]) lines.push(`${nameOf(c.iso2)}: ${c.top[0].title} (${c.top[0].source}).`);
    const moved = [...p.markets].sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 4);
    if (moved.length) lines.push(`Markets: ${moved.map((m) => `${m.name} ${m.change < 0 ? "fell" : "rose"} ${pct(m.change)}`).join(", ")}.`);
  }
  const events = (s?.stories ?? []).slice(0, 5);
  const html = [
    `<h2>The world in sixty seconds</h2>`,
    ...lines.map((l) => `<p>${esc(l)}</p>`),
    events.length ? `<h2>One event, every framing</h2>` : "",
    ...events.map((e) => `<p><strong>${esc(e.title)}</strong><br/>${e.tellings.length} newsrooms in ${e.regions} regions: ${e.tellings.slice(0, 4).map((t) => `<a href="${esc(t.url)}">${esc(t.source)}</a>`).join(", ")}</p>`),
    `<p><a href="${site}/global">Open the global desk</a></p>`,
  ].join("\n");
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>Bosley · the daily briefing</title>
<link>${site}/global</link>
<atom:link href="${site}/briefing.xml" rel="self" type="application/rss+xml"/>
<description>The world in sixty seconds and the day's most widely carried stories, from the newsrooms' own feeds. No account.</description>
<language>en</language>
<item>
<title>The world on ${day}</title>
<link>${site}/global?d=${day}</link>
<guid isPermaLink="false">bosley-briefing-${day}</guid>
<pubDate>${new Date().toUTCString()}</pubDate>
<description>${esc(html)}</description>
</item>
</channel>
</rss>`;
  return new Response(xml, {
    headers: {
      "content-type": "application/rss+xml; charset=utf-8",
      "cache-control": "public, max-age=300",
      "vercel-cdn-cache-control": "max-age=1800, stale-while-revalidate=3600",
    },
  });
};
