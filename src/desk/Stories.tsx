import { useState } from "react";
import { useFeed } from "./api";
import { readHere } from "./Reader";
import { countryByIso } from "./catalog";
import { ago, flag } from "./format";
import { LiveBadge, Panel, Skeleton } from "./kit";
import { ShareButton } from "./share";

interface Telling { title: string; url: string; source: string; published: string | null; iso2: string | null; region: string | null }
interface StoriesData {
  stories: { title: string; about: string[]; tellings: Telling[]; regions: number }[];
  read: number;
  newsrooms: number;
}

const nameOf = (iso: string) => countryByIso.get(iso)?.name ?? (iso === "HK" ? "Hong Kong" : iso);

function StoryCard({ s }: { s: StoriesData["stories"][number] }) {
  const [open, setOpen] = useState(false);
  const shown = open ? s.tellings : s.tellings.slice(0, 3);
  return (
    <li className="story">
      <p className="story-meta">
        {s.about.map((c) => (
          <a key={c} href={`/global/country?c=${c}`} title={nameOf(c)}>
            <span aria-hidden="true">{flag(c)}</span> {nameOf(c)}
          </a>
        ))}
        <span>
          {s.tellings.length} newsrooms{s.regions > 1 ? ` · ${s.regions} regions` : ""}
        </span>
      </p>
      <p className="story-title">{s.title}</p>
      <ul className="story-tellings">
        {shown.map((t) => (
          <li key={t.url}>
            <a href={t.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" onClick={readHere({ url: t.url, title: t.title, source: t.source })}>
              <span className="story-src">
                {t.iso2 && <span aria-hidden="true">{flag(t.iso2)} </span>}
                {t.source}
                {t.published && <span className="story-ago"> · {ago(t.published)}</span>}
              </span>
              <span className="story-line">{t.title}</span>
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
        <ShareButton title={s.title} text={`${s.title} — as ${s.tellings.length} newsrooms tell it`} path="/global#stories" />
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
  if (feed.isLoading) return <Skeleton rows={6} className="srf-card srf-pad" />;
  if (!d || d.stories.length === 0) return null;
  return (
    <div id="stories">
      <Panel i={3} title={<>One event, <em className="italic">every framing</em></>} sub="The same story as newsrooms in different parts of the world headline it." actions={<span className="flex items-center gap-2"><LiveBadge at={feed.data?.at} fetching={feed.isFetching} />{more}</span>}>
        <ol className="story-grid">
          {d.stories.slice(0, limit).map((s) => (
            <StoryCard key={s.tellings[0]!.url} s={s} />
          ))}
        </ol>
        <p className="srf-hint mt-4">
          {d.read} headlines from {d.newsrooms} newsrooms, grouped when they share three meaning words (or two and a named country). A group is shown only when three newsrooms carry it. Headlines are each newsroom's own.
        </p>
      </Panel>
    </div>
  );
}
