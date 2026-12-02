import { useMemo, useState } from "react";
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
              <span className="block text-[11.5px] font-mono text-[hsl(40_91%_75%)]">{away(e, now)}</span>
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
        <Kpi i={2} label="Next vote" value={next ? `${next.iso2 ? `${flag(next.iso2)} ` : ""}${next.country}` : "—"} foot={next ? `${next.what} · ${away(next, now)}` : "none scheduled"} />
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
