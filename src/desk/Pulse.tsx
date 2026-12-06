import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useFeed, type NewsItem } from "./api";
import { countryByIso } from "./catalog";
import { flag } from "./format";
import { LiveBadge, Panel, Skeleton } from "./kit";

interface PulseData {
  countries: { iso2: string; count: number; top: NewsItem[] }[];
  read: number;
  outlets: number;
  markets: { name: string; last: number; change: number; day: string }[];
}

const nameOf = (iso: string) => countryByIso.get(iso)?.name ?? (iso === "HK" ? "Hong Kong" : iso);
const pct = (v: number) => `${Math.abs(v * 100).toFixed(2)} percent`;

/** The briefing, as sentences: only headlines and figures the desk already holds. */
function compose(d: PulseData): string[] {
  const lines: string[] = [];
  const top = d.countries.slice(0, 5);
  if (top.length) lines.push(`Across ${d.outlets} newsrooms and ${d.read} headlines, the world is talking most about ${top.map((c) => nameOf(c.iso2)).join(", ").replace(/, ([^,]*)$/, " and $1")}.`);
  for (const c of top.slice(0, 4)) if (c.top[0]) lines.push(`${nameOf(c.iso2)}: ${c.top[0].title.replace(/\s+[-–|]\s+[^-–|]{2,30}$/, "")}. From ${c.top[0].source}.`);
  const moved = [...d.markets].sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  if (moved.length) {
    lines.push(`In the markets, ${moved.slice(0, 4).map((m) => `${m.name} ${m.change < 0 ? "fell" : "rose"} ${pct(m.change)}`).join(", ").replace(/, ([^,]*)$/, " and $1")}.`);
  }
  return lines;
}

/** The pulse and its briefing share one feed and one voice. */
function usePulse() {
  const feed = useFeed<PulseData>("pulse");
  const d = feed.data?.data;
  const lines = useMemo(() => (d ? compose(d) : []), [d]);
  return { feed, d, lines };
}

/** World pulse: which countries the wires are talking about right now. */
export function PulseList({ i = 1 }: { i?: number }) {
  const { feed, d } = usePulse();
  if (feed.isLoading) return <Skeleton rows={12} className="srf-card srf-pad" />;
  if (!d || d.countries.length === 0) return null;
  const max = d.countries[0]!.count;
  return (
    <Panel i={i} title="World pulse" sub={`Countries by how many headlines name them right now, across ${d.outlets} newsrooms.`} actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} />}>
      <ol className="grid gap-1">
        {d.countries.slice(0, 12).map((c) => (
          <li key={c.iso2}>
            <a href={`/global/country?c=${c.iso2}`} className="pulse-row" title={c.top[0]?.title}>
              <span className="pulse-name">
                <span aria-hidden="true">{flag(c.iso2)}</span> {nameOf(c.iso2)}
              </span>
              <span className="pulse-track" aria-hidden="true">
                <span className="pulse-bar" style={{ width: `${Math.max(4, (c.count / max) * 100)}%` }} />
              </span>
              <span className="pulse-n">{c.count}</span>
            </a>
          </li>
        ))}
      </ol>
      <p className="srf-hint mt-3">A count of headlines, not a measure of importance. Pick a country to open its file.</p>
    </Panel>
  );
}

/**
 * The world in sixty seconds: a short briefing built from the pulse's
 * headlines and the day's market moves. It can be read aloud by the
 * browser's own voice; nothing is sent anywhere to do it.
 */
export function Brief({ i = 2, more }: { i?: number; more?: ReactNode }) {
  const { feed, d, lines } = usePulse();
  const [speaking, setSpeaking] = useState(false);
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const speak = () => {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(lines.join(" "));
    u.rate = 1;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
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
      <ul className="grid gap-3">
        {lines.map((l) => (
          <li key={l} className="text-[14.5px] leading-relaxed text-foreground/90">{l}</li>
        ))}
      </ul>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-foreground/70">
        {d.countries.slice(0, 4).flatMap((c) => c.top.slice(0, 1)).map((s) => (
          <li key={s.url}>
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
