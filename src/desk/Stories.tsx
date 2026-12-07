import { useState } from "react";
import { useFeed } from "./api";
import { readHere } from "./Reader";
import { countryByIso } from "./catalog";
import { ago, flag } from "./format";
import { LiveBadge, Panel, Skeleton } from "./kit";
import { ShareButton } from "./share";
import { keywords } from "./sides";
import { OwnerTag } from "./kit";

interface Telling { title: string; url: string; source: string; published: string | null; iso2: string | null; region: string | null }
interface StoriesData {
  stories: { title: string; about: string[]; tellings: Telling[]; regions: number; spreadHours?: number | null; divergence?: number | null; claims?: { what: string; values: number[] }[] }[];
  read: number;
  newsrooms: number;
}

/** A story's address: a short fingerprint of its lead headline, stable while the story is on the wire. */
export const storyId = (title: string) => {
  let h = 0x811c9dc5;
  for (const ch of title.toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(36);
};

const nameOf = (iso: string) => countryByIso.get(iso)?.name ?? (iso === "HK" ? "Hong Kong" : iso);

function StoryCard({ s, picked }: { s: StoriesData["stories"][number]; picked?: boolean }) {
  const [open, setOpen] = useState(!!picked);
  const shown = open ? s.tellings : s.tellings.slice(0, 3);
  // the words most tellings share stay plain; each newsroom's own words stand out when opened
  const common = (() => {
    const tally = new Map<string, number>();
    for (const t of s.tellings) for (const w of keywords(t.title)) tally.set(w, (tally.get(w) ?? 0) + 1);
    return new Set([...tally].filter(([, n]) => n * 2 >= s.tellings.length).map(([w]) => w));
  })();
  const mark = (title: string) =>
    title.split(/(\s+)/).map((part, k) => {
      const w = [...keywords(part)][0];
      return w && !common.has(w) ? <mark key={k} className="story-own">{part}</mark> : part;
    });
  return (
    <li className={`story${picked ? " is-picked" : ""}`} id={`story-${storyId(s.title)}`}>
      <p className="story-meta">
        {s.about.map((c) => (
          <a key={c} href={`/global/country?c=${c}`} title={nameOf(c)}>
            <span aria-hidden="true">{flag(c)}</span> {nameOf(c)}
          </a>
        ))}
        <span>
          {s.tellings.length} newsrooms{s.regions > 1 ? ` · ${s.regions} regions` : ""}
          {s.spreadHours != null && s.spreadHours > 0 ? ` · spread over ${s.spreadHours < 1 ? "under an hour" : `${Math.round(s.spreadHours)}h`}` : ""}
        </span>
        {s.divergence != null && s.divergence >= 0.8 && (
          <span className="story-framed" title={`On average two of these headlines share only ${Math.round((1 - s.divergence) * 100)}% of their words`}>framed very differently</span>
        )}
      </p>
      <p className="story-title">{s.title}</p>
      {s.claims?.map((c) => (
        <p key={c.what} className="story-claims" title="Different newsrooms give different figures. These are their claims; the desk does not pick one.">
          claims diverge · {c.what}: {c.values.map((v) => v.toLocaleString("en-US")).join(" / ")}
        </p>
      ))}
      <ul className={`story-tellings${open ? " is-open" : ""}`}>
        {shown.map((t, k) => (
          <li key={t.url} style={{ "--k": k } as React.CSSProperties}>
            <a href={t.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" onClick={readHere({ url: t.url, title: t.title, source: t.source })}>
              <span className="story-src">
                {t.iso2 && <span aria-hidden="true">{flag(t.iso2)} </span>}
                {t.source}
                <OwnerTag source={t.source} />
                {t.published && <span className="story-ago"> · {ago(t.published)}</span>}
              </span>
              <span className="story-line">{open ? mark(t.title) : t.title}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="story-foot">
        {s.tellings.length > 3 && (
          <button type="button" className="srf-clear !text-[12.5px]" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "show fewer" : `all ${s.tellings.length} tellings`}
          </button>
        )}
        <ShareButton title={s.title} text={`${s.title} — as ${s.tellings.length} newsrooms tell it`} path={`/global?story=${storyId(s.title)}#story-${storyId(s.title)}`} />
      </p>
    </li>
  );
}

/**
 * One event, every framing: headlines from the world's newsrooms that report
 * the same event, set side by side. Grouping is by shared words, stated in
 * the footnote; nothing is rewritten.
 */
export function Stories({ limit = 8, more }: { limit?: number; more?: React.ReactNode }) {
  const feed = useFeed<StoriesData>("stories");
  const d = feed.data?.data;
  const want = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("story") : null;
  if (feed.isLoading) return <Skeleton rows={6} className="srf-card srf-pad" />;
  if (!d || d.stories.length === 0) return null;
  const hit = want ? d.stories.findIndex((x) => storyId(x.title) === want) : -1;
  // a shared story comes first, open; one that has rolled off the wire says so
  const list = hit > 0 ? [d.stories[hit]!, ...d.stories.filter((_, k) => k !== hit)] : d.stories;
  return (
    <div id="stories">
      <Panel i={3} title={<>One event, <em className="italic">every framing</em></>} sub="The same story as newsrooms in different parts of the world headline it." actions={<span className="flex items-center gap-2"><LiveBadge at={feed.data?.at} fetching={feed.isFetching} />{more}</span>}>
        {want && hit < 0 && <p className="srf-hint mb-3">The story in that link has rolled off the wire since it was shared. These are the events being carried now.</p>}
        <ol className="story-grid" aria-live="polite" aria-relevant="additions">
          {list.slice(0, limit).map((s) => (
            <StoryCard key={s.tellings[0]!.url} s={s} picked={!!want && storyId(s.title) === want} />
          ))}
        </ol>
        <p className="srf-hint mt-4">
          {d.read} headlines from {d.newsrooms} newsrooms, grouped when they share three meaning words (or two and a named country). A group is shown only when three newsrooms carry it. Headlines are each newsroom's own.
        </p>
      </Panel>
    </div>
  );
}
