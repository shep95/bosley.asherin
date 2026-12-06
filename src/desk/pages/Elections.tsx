import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { useFeed } from "../api";
import { countryByIso, REGIONS, type Region } from "../catalog";
import { exact, flag } from "../format";
import { Kpi, LiveBadge, Panel, Skeleton, Unavailable } from "../kit";

interface Election {
  date: string | null;
  month: string | null;
  year: number;
  country: string;
  iso2: string | null;
  what: string;
  url: string;
}
interface ElectionsData {
  elections: Election[];
  years: number[];
  source: string;
}

const DAY = 86_400_000;

interface Macro { iso2: string; population: number | null }

/** Time left to a vote's day, ticking: days and hours far out, seconds in the last minute, then "voting now". */
function Countdown({ date }: { date: string }) {
  const [now, setNow] = useState(Date.now());
  const target = Date.parse(`${date}T00:00:00Z`);
  const left = target - now;
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), left < 120_000 ? 1000 : 30_000);
    return () => window.clearInterval(id);
  }, [left < 120_000]); // eslint-disable-line react-hooks/exhaustive-deps
  if (left <= 0) return <span className="srf-good">voting now</span>;
  const d = Math.floor(left / DAY), h = Math.floor((left % DAY) / 3_600_000), m = Math.floor((left % 3_600_000) / 60_000), sec = Math.floor((left % 60_000) / 1000);
  return <span className="font-mono tabular-nums">{left < 60_000 ? `${sec}s` : d ? `${d}d ${h}h` : `${h}h ${m}m`}</span>;
}

/** The next ninety days as one line: each vote a dot on its day, sized by how many people live there. */
function Timeline({ items, now, pop }: { items: Election[]; now: number; pop: Map<string, number> }) {
  const W = 1000, H = 120, span = 90 * DAY;
  const dated = items.filter((e) => e.date && Date.parse(`${e.date}T00:00:00Z`) >= now && Date.parse(`${e.date}T00:00:00Z`) <= now + span);
  const maxPop = Math.max(1, ...dated.map((e) => pop.get(e.iso2 ?? "") ?? 0));
  const x = (t: number) => 20 + ((t - now) / span) * (W - 40);
  const months: number[] = [];
  for (let t = new Date(now); t.getTime() <= now + span; t = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 1))) if (t.getTime() > now) months.push(t.getTime());
  const lanes: number[] = [];
  return (
    <div className="vote-timeline">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${dated.length} national votes in the next ninety days`}>
        <line x1={20} x2={W - 20} y1={H - 26} y2={H - 26} className="vt-axis" />
        {months.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={H - 30} y2={H - 22} className="vt-axis" />
            <text x={x(t)} y={H - 8} className="vt-label">{new Date(t).toLocaleDateString("en-GB", { month: "short" })}</text>
          </g>
        ))}
        {dated.map((e) => {
          const t = Date.parse(`${e.date}T00:00:00Z`);
          const r = 4 + 12 * Math.sqrt((pop.get(e.iso2 ?? "") ?? 0) / maxPop);
          // stack dots on the same stretch of days so none hides another
          let lane = 0;
          while (lanes[lane] != null && x(t) - lanes[lane]! < 22) lane++;
          lanes[lane] = x(t);
          return (
            <a key={`${e.country}${e.what}${e.date}`} href={e.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">
              <circle cx={x(t)} cy={H - 26 - 14 - lane * 22} r={r} className="vt-dot">
                <title>{`${e.country}: ${e.what}, ${when(e)}`}</title>
              </circle>
            </a>
          );
        })}
        <text x={20} y={14} className="vt-label" textAnchor="start">today</text>
      </svg>
    </div>
  );
}
const when = (e: Election) => (e.date ? new Date(`${e.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" }) : e.month ? `${e.month} ${e.year}, day not set` : `${e.year}, date not set`);
const away = (e: Election, now: number) => {
  if (!e.date) return "";
  const d = Math.round((Date.parse(`${e.date}T00:00:00Z`) - now) / DAY);
  return d === 0 ? "today" : d === 1 ? "tomorrow" : d > 0 ? `in ${d} days` : d === -1 ? "yesterday" : `${-d} days ago`;
};

/**
 * Every nation's vote: what is being decided now, what is coming, and what
 * was just held. Dates as published; an election with no date set says so.
 */
export default function Elections() {
  const feed = useFeed<ElectionsData>("elections");
  const macro = useFeed<Macro[]>("macro");
  const pop = useMemo(() => new Map((macro.data?.data ?? []).filter((r) => r.population).map((r) => [r.iso2, r.population!])), [macro.data]);
  const [region, setRegion] = useState<Region | "all">("all");
  const [find, setFind] = useState("");
  const now = useMemo(() => new Date(new Date().toISOString().slice(0, 10)).getTime(), []);

  const all = feed.data?.data.elections ?? [];
  const shown = useMemo(() => {
    const n = find.trim().toLowerCase();
    return all.filter((e) => (region === "all" || (e.iso2 && countryByIso.get(e.iso2)?.region === region)) && (!n || `${e.country} ${e.what}`.toLowerCase().includes(n)));
  }, [all, region, find]);
  const time = (e: Election) => (e.date ? Date.parse(`${e.date}T00:00:00Z`) : null);
  const recent = shown.filter((e) => { const t = time(e); return t != null && t < now && t >= now - 30 * DAY; }).reverse();
  const today = shown.filter((e) => time(e) === now);
  const coming = shown.filter((e) => { const t = time(e); return t != null && t > now; });
  const undated = shown.filter((e) => !e.date && e.year >= new Date(now).getUTCFullYear());

  if (feed.isLoading) return <Skeleton rows={12} className="srf-card srf-pad" />;
  if (feed.error || !all.length) return <Panel><Unavailable error={feed.error} onRetry={feed.refetch} /></Panel>;

  const List = ({ items }: { items: Election[] }) => (
    <ul className="grid gap-1">
      {items.map((e) => (
        <li key={`${e.country}${e.what}${e.date ?? e.month ?? ""}${e.year}`}>
          <a className="vote-row" href={e.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">
            <span className="vote-flag" aria-hidden="true">{e.iso2 ? flag(e.iso2) : "·"}</span>
            <span className="min-w-0">
              <span className="block text-[14px] text-foreground truncate">{e.country}</span>
              <span className="block text-[12.5px] text-foreground/70 truncate">{e.what}</span>
            </span>
            <span className="text-right">
              <span className="block text-[12.5px] text-foreground/85 whitespace-nowrap">{when(e)}</span>
              <span className="block text-[11.5px] font-mono text-[#CECDC3]">{away(e, now)}</span>
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-foreground/40" />
          </a>
        </li>
      ))}
    </ul>
  );
  const next = coming[0];
  return (
    <>
      <section className="srf-kpis" aria-label="headline">
        <Kpi i={1} label="Voting today" value={exact(today.length)} foot={today.length ? today.map((e) => e.country).slice(0, 3).join(", ") : "no national vote today"} live={today.length > 0} />
        <Kpi i={2} label="Next vote" value={next ? `${next.iso2 ? `${flag(next.iso2)} ` : ""}${next.country}` : "—"} foot={next ? <>{next.what} · {next.date ? <Countdown date={next.date} /> : away(next, now)}</> : "none scheduled"} />
        <Kpi i={3} label="Coming up" value={exact(coming.length)} foot={`dated votes through ${feed.data!.data.years.at(-1)}`} />
        <Kpi i={4} label="Held in the last 30 days" value={exact(recent.length)} foot="national elections and referendums" />
      </section>

      <Panel i={5} actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} label="calendar" />} title="Every nation's vote" sub="National elections and referendums, as scheduled. Pick one for its full record.">
        <div className="srf-filters-top mb-2">
          <div className="srf-chips">
            {(["all", ...REGIONS] as const).map((r) => (
              <button key={r} type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={region === r} onClick={() => setRegion(r)}>
                {r === "all" ? "World" : r}
              </button>
            ))}
          </div>
          <label className="srf-search min-w-[220px] flex-1">
            <Search />
            <span className="srf-sr">Find a country or kind of vote</span>
            <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="a country, president, parliament, referendum" />
          </label>
        </div>
      </Panel>

      <Panel i={5} title="The next ninety days" sub="Each national vote on its day; a bigger dot means more people live there. Tap one for its record.">
        <Timeline items={shown} now={now} pop={pop} />
      </Panel>

      <div className="grid gap-[18px] lg:grid-cols-2 items-start">
        <Panel i={6} title={today.length ? "Voting today, and coming up" : "Coming up"} sub="Soonest first.">
          {today.length + coming.length ? <List items={[...today, ...coming].slice(0, 60)} /> : <p className="text-[13.5px] text-foreground/70 py-4">No dated vote matches.</p>}
        </Panel>
        <div className="grid gap-[18px]">
          <Panel i={7} title="Just held" sub="The last thirty days, most recent first.">
            {recent.length ? <List items={recent} /> : <p className="text-[13.5px] text-foreground/70 py-4">No national vote in the last thirty days matches.</p>}
          </Panel>
          {undated.length > 0 && (
            <Panel i={8} title="Expected, date not set" sub="Due, but no day has been announced.">
              <List items={undated} />
            </Panel>
          )}
        </div>
      </div>
      <p className="srf-hint">Source: {feed.data?.data.source}, read every six hours. Dates can move; each row links to its record.</p>
    </>
  );
}
