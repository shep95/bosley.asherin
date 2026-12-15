import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useFeed, type NewsItem } from "./api";
import { countryByIso } from "./catalog";
import { flag } from "./format";
import { LiveBadge, Panel, Skeleton } from "./kit";

export interface PulseData {
  /** usual: this country's mean daily count over the last week on record; times: today against that */
  countries: { iso2: string; count: number; top: NewsItem[]; usual?: number | null; times?: number | null }[];
  read: number;
  outlets: number;
  markets: { name: string; last: number; change: number; day: string }[];
  /** how many earlier days the "usual" is measured over (0 until a few days are on record) */
  days?: number;
}

/** What this device saw last time the desk was open: kept in this browser only, never sent. */
export interface LastVisit { at: number; top: string[]; markets: Record<string, number> }
const VISIT = "bosley:last-visit";
export function readVisit(): LastVisit | null {
  try {
    return JSON.parse(localStorage.getItem(VISIT) ?? "null") as LastVisit | null;
  } catch {
    return null;
  }
}
function saveVisit(d: PulseData) {
  try {
    localStorage.setItem(VISIT, JSON.stringify({ at: Date.now(), top: d.countries.slice(0, 5).map((c) => c.iso2), markets: Object.fromEntries(d.markets.map((m) => [m.name, m.last])) }));
  } catch {
    /* private mode */
  }
}
export const sinceText = (ms: number) => (ms < 3_600_000 ? `${Math.max(1, Math.round(ms / 60_000))} minutes` : ms < 2 * 86_400_000 ? `${Math.round(ms / 3_600_000)} hours` : `${Math.round(ms / 86_400_000)} days`);

const nameOf = (iso: string) => countryByIso.get(iso)?.name ?? (iso === "HK" ? "Hong Kong" : iso);
const pct = (v: number) => `${Math.abs(v * 100).toFixed(2)} percent`;

/** The briefing, as sentences: only headlines and figures the desk already holds. */
function compose(d: PulseData, last: LastVisit | null): string[] {
  const lines: string[] = [];
  // the most unusual first, once there is a week to compare with; volume alone otherwise
  const ranked = d.days && d.days >= 3 ? [...d.countries].sort((a, b) => (b.times ?? 0) - (a.times ?? 0) || b.count - a.count) : d.countries;
  const top = ranked.slice(0, 5);
  if (top.length) {
    const odd = top.filter((c) => (c.times ?? 0) >= 2);
    lines.push(
      d.days && d.days >= 3 && odd.length
        ? `Across ${d.outlets} newsrooms and ${d.read} headlines, the most unusual attention is on ${odd.map((c) => `${nameOf(c.iso2)} (${(c.times ?? 0).toFixed(1)}× its usual)`).join(", ").replace(/, ([^,]*)$/, " and $1")}.`
        : `Across ${d.outlets} newsrooms and ${d.read} headlines, the world is talking most about ${top.map((c) => nameOf(c.iso2)).join(", ").replace(/, ([^,]*)$/, " and $1")}.`,
    );
  }
  for (const c of top.slice(0, 4)) if (c.top[0]) lines.push(`${nameOf(c.iso2)}: ${c.top[0].title.replace(/\s+[-–|]\s+[^-–|]{2,30}$/, "")}. From ${c.top[0].source}.`);
  const moved = [...d.markets].sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  if (moved.length) {
    lines.push(`In the markets, ${moved.slice(0, 4).map((m) => `${m.name} ${m.change < 0 ? "fell" : "rose"} ${pct(m.change)}`).join(", ").replace(/, ([^,]*)$/, " and $1")}.`);
  }
  // what changed since this device last opened the desk (kept on the device only)
  if (last && Date.now() - last.at > 20 * 60_000) {
    const fresh = d.countries.slice(0, 5).filter((c) => !last.top.includes(c.iso2)).map((c) => nameOf(c.iso2));
    const moves = d.markets
      .filter((m) => last.markets[m.name])
      .map((m) => ({ name: m.name, ch: m.last / last.markets[m.name]! - 1 }))
      .filter((m) => Math.abs(m.ch) >= 0.005)
      .sort((a, b) => Math.abs(b.ch) - Math.abs(a.ch))
      .slice(0, 2);
    const parts = [
      fresh.length ? `newly in the news: ${fresh.join(", ").replace(/, ([^,]*)$/, " and $1")}` : "",
      moves.length ? moves.map((m) => `${m.name} ${m.ch < 0 ? "down" : "up"} ${pct(m.ch)}`).join(", ") : "",
    ].filter(Boolean);
    lines.push(parts.length ? `Since your last visit ${sinceText(Date.now() - last.at)} ago: ${parts.join("; ")}.` : `Since your last visit ${sinceText(Date.now() - last.at)} ago, little has changed at the top.`);
  }
  return lines;
}

/** The pulse and its briefing share one feed and one voice. */
export function usePulse(withSince = true) {
  const feed = useFeed<PulseData>("pulse");
  const d = feed.data?.data;
  const [last] = useState(readVisit);
  const lines = useMemo(() => (d ? compose(d, withSince ? last : null) : []), [d, last, withSince]);
  // remember this visit when leaving (so the next one has something to compare with)
  useEffect(() => {
    if (!d) return;
    const save = () => saveVisit(d);
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [d]);
  return { feed, d, lines };
}

/** World pulse: which countries the wires are talking about right now. */
export function PulseList({ i = 1 }: { i?: number }) {
  const { feed, d } = usePulse();
  const [odd, setOdd] = useState(false);
  if (feed.isLoading) return <Skeleton rows={12} className="srf-card srf-pad" />;
  if (!d || d.countries.length === 0) return null;
  const max = Math.max(...d.countries.map((c) => c.count));
  const canOdd = (d.days ?? 0) >= 3;
  const list = odd && canOdd ? [...d.countries].sort((a, b) => (b.times ?? 0) - (a.times ?? 0)) : d.countries;
  return (
    <Panel
      i={i}
      title="World pulse"
      sub={canOdd ? `Countries by how many headlines name them now, across ${d.outlets} newsrooms, and against their own last ${d.days} days.` : `Countries by how many headlines name them right now, across ${d.outlets} newsrooms.`}
      actions={
        <span className="flex items-center gap-2">
          {canOdd && (
            <span className="srf-seg" role="group" aria-label="order">
              <button type="button" aria-pressed={!odd} onClick={() => setOdd(false)}>most named</button>
              <button type="button" aria-pressed={odd} onClick={() => setOdd(true)}>most unusual</button>
            </span>
          )}
          <LiveBadge at={feed.data?.at} fetching={feed.isFetching} />
        </span>
      }
    >
      <ol className="grid gap-1">
        {list.slice(0, 12).map((c) => (
          <li key={c.iso2}>
            <a href={`/global/country?c=${c.iso2}`} className="pulse-row" title={c.top[0]?.title}>
              <span className="pulse-name">
                <span aria-hidden="true">{flag(c.iso2)}</span> {nameOf(c.iso2)}
              </span>
              <span className="pulse-track" aria-hidden="true">
                <span className="pulse-bar" style={{ width: `${Math.max(4, (c.count / max) * 100)}%` }} />
              </span>
              <span className="pulse-n">
                {c.count}
                {c.times != null && c.times >= 2 && <span className="pulse-odd" title={`usually about ${c.usual?.toFixed(1)} a day`}>{c.times.toFixed(1)}×</span>}
              </span>
            </a>
          </li>
        ))}
      </ol>
      <p className="srf-hint mt-3">A count of headlines, not a measure of importance.{canOdd ? " × marks a country named at least twice as often as its usual day." : " Once a few days are on record, each country is also set against its own usual."} Pick a country to open its file.</p>
    </Panel>
  );
}

/**
 * The world in sixty seconds: a short briefing built from the pulse's
 * headlines and the day's market moves. It can be read aloud by the
 * browser's own voice; nothing is sent anywhere to do it.
 */
export function Brief({ i = 2, more, since = true }: { i?: number; more?: ReactNode; since?: boolean }) {
  const { feed, d, lines } = usePulse(since);
  const [speaking, setSpeaking] = useState(false);
  // where the voice is: a character offset into the joined lines, from the speech engine's word boundaries
  const [at, setAt] = useState<number | null>(null);
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  const starts = lines.reduce<number[]>((acc, l, k) => (acc.push(k === 0 ? 0 : acc[k - 1]! + lines[k - 1]!.length + 1), acc), []);
  const lineAt = at == null ? -1 : starts.reduce((found, s0, k) => (s0 <= at ? k : found), -1);

  const speak = () => {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      setAt(null);
      return;
    }
    const u = new SpeechSynthesisUtterance(lines.join(" "));
    u.rate = 1;
    u.onboundary = (e) => setAt(e.charIndex);
    u.onend = () => (setSpeaking(false), setAt(null));
    u.onerror = () => (setSpeaking(false), setAt(null));
    synth.cancel();
    synth.speak(u);
    setSpeaking(true);
  };

  if (feed.isLoading) return <Skeleton rows={6} className="srf-card srf-pad" />;
  if (!d || !lines.length) return null;
  return (
    <Panel
      i={i}
      title={<>The world in <em className="italic">sixty seconds</em></>}
      sub="Built from the headlines and market figures on this desk. Nothing is added."
      actions={
        <span className="flex items-center gap-2">
          {canSpeak && (
            <button type="button" className="pin-btn" aria-pressed={speaking} onClick={speak}>
              {speaking ? <VolumeX /> : <Volume2 />} {speaking ? "stop" : "read it to me"}
            </button>
          )}
          {more}
        </span>
      }
    >
      <ul className="grid gap-3" aria-live="polite" aria-atomic="false">
        {lines.map((l, k) => (
          <li key={l} className={`text-[14.5px] leading-relaxed text-foreground/90 brief-line${k === lineAt ? " is-now" : ""}`}>
            {k === lineAt && at != null
              ? // the word being spoken lights up, as lyrics do
                l.split(/(\s+)/).reduce<{ out: React.ReactNode[]; pos: number }>((acc, part, j) => {
                  const here = starts[k]! + acc.pos;
                  acc.out.push(part.trim() && at >= here && at < here + part.length + 1 ? <mark key={j} className="brief-word">{part}</mark> : part);
                  acc.pos += part.length;
                  return acc;
                }, { out: [], pos: 0 }).out
              : l}
          </li>
        ))}
      </ul>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-foreground/70">
        {/* one link per story: a headline that names two of the top countries is listed once */}
        {d.countries.slice(0, 4).flatMap((c) => c.top.slice(0, 1)).filter((s, k, all) => all.findIndex((x) => x.url === s.url) === k).map((s, k) => (
          <li key={s.url} className={lineAt === k + 1 ? "brief-src is-now" : "brief-src"}>
            <a className="side-more !ml-0" href={s.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">{s.source} ↗</a>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Both, side by side. */
export function Pulse() {
  return (
    <div className="grid gap-[18px] lg:grid-cols-[1.05fr_1fr] items-start">
      <PulseList />
      <Brief />
    </div>
  );
}
