import { useMemo, useState } from "react";
import { Play, Search } from "lucide-react";
import { useFeed } from "../api";
import { countryByIso } from "../catalog";
import { exact, flag } from "../format";
import { Kpi, LiveBadge, Panel, Skeleton, Unavailable } from "../kit";
import { channelById, SCOPES, type Channel, type Scope } from "../streams";

interface StreamsData {
  live: { id: string; u: number }[];
  checked: number;
  total: number;
}

const countryName = (iso: string) => countryByIso.get(iso)?.name ?? (iso === "HK" ? "Hong Kong" : iso);

/**
 * Every newsroom on air right now, straight from the broadcaster: each
 * stream is the channel's own, played here with no platform in between. A
 * channel is listed only after the server has seen its stream answering.
 */
export default function Live() {
  const feed = useFeed<StreamsData>("streams");
  const [scope, setScope] = useState<Scope | "all">("all");
  const [country, setCountry] = useState("all");
  const [find, setFind] = useState("");
  // the wall: up to four streams to watch side by side
  const [wall, setWall] = useState<string[]>([]);

  const live = useMemo(
    () =>
      (feed.data?.data.live ?? [])
        .map((s) => ({ ...s, ch: channelById.get(s.id) }))
        .filter((s): s is { id: string; u: number; ch: Channel } => !!s.ch),
    [feed.data],
  );
  const countries = useMemo(() => [...new Set(live.map((s) => s.ch.iso2))].sort((a, b) => countryName(a).localeCompare(countryName(b))), [live]);
  const shown = useMemo(() => {
    const needle = find.trim().toLowerCase();
    return live
      .filter((s) => (scope === "all" || s.ch.scope === scope) && (country === "all" || s.ch.iso2 === country))
      .filter((s) => !needle || `${s.ch.name} ${s.ch.place ?? ""} ${countryName(s.ch.iso2)}`.toLowerCase().includes(needle));
  }, [live, scope, country, find]);

  if (feed.isLoading) return <Skeleton rows={10} className="srf-card srf-pad" />;
  if (feed.error || !feed.data) return <Panel><Unavailable error={feed.error} onRetry={feed.refetch} /></Panel>;

  const key = (s: { id: string; u: number }) => `${s.id}.${s.u}`;
  const d = feed.data.data;
  return (
    <>
      <section className="srf-kpis" aria-label="headline">
        <Kpi i={1} label="On air now" value={exact(live.length)} foot={`of ${exact(d.checked)} broadcasters asked`} live />
        <Kpi i={2} label="Countries live" value={exact(countries.length)} foot="with a newsroom broadcasting" />
        <Kpi i={3} label="Languages" value={exact(new Set(live.map((s) => s.ch.lang ?? "en")).size)} foot="among the streams on air" />
        <Kpi i={4} label="City & state" value={exact(live.filter((s) => s.ch.scope === "local").length)} foot="local newsrooms on air" />
      </section>

      <Panel
        i={5}
        title="Live newsrooms"
        sub="Each broadcaster's own stream, played here directly. Pick one to watch, or add up to four to the wall."
        actions={<LiveBadge at={feed.data.at} fetching={feed.isFetching} />}
      >
        <div className="srf-filters-top mb-4">
          <div className="srf-field">
            <p className="srf-flabel">Reach</p>
            <div className="srf-seg" role="group" aria-label="reach">
              <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>All</button>
              {SCOPES.map((x) => (
                <button key={x.id} type="button" aria-pressed={scope === x.id} onClick={() => setScope(x.id)}>
                  {x.label}
                </button>
              ))}
            </div>
          </div>
          <label className="srf-search min-w-[240px] flex-1">
            <Search />
            <span className="srf-sr">Find a newsroom, city or country</span>
            <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="any newsroom, city or country" />
          </label>
        </div>
        <div className="srf-chips mb-5">
          <button type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={country === "all"} onClick={() => setCountry("all")}>
            Every country
          </button>
          {countries.map((iso) => (
            <button key={iso} type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={country === iso} onClick={() => setCountry(country === iso ? "all" : iso)}>
              <span aria-hidden="true">{flag(iso)}</span> {countryName(iso)}
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <p className="text-[13.5px] text-foreground/70 py-8 text-center">No newsroom matching that is on air right now. Live line-ups change through the day.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((s) => {
              const where = s.ch.place ? `${s.ch.place}, ${countryName(s.ch.iso2)}` : countryName(s.ch.iso2);
              const on = wall.includes(key(s));
              return (
                <li key={s.id} className="relative">
                  <button
                    type="button"
                    className="stream-add"
                    aria-pressed={on}
                    disabled={!on && wall.length >= 4}
                    onClick={() => setWall((w) => (on ? w.filter((x) => x !== key(s)) : [...w, key(s)]))}
                  >
                    {on ? "✓ on the wall" : "+ wall"}
                  </button>
                  <a href={`/watch?c=${key(s)}`} className="stream stream-plate group">
                    <span className="stream-flag" aria-hidden="true">{flag(s.ch.iso2)}</span>
                    <span className="stream-body">
                      <span className="stream-name">
                        {s.ch.name}
                        {s.ch.lang && <span className="srf-chip-n uppercase">{s.ch.lang}</span>}
                      </span>
                      <span className="stream-foot">
                        <span className="stream-live">live</span>
                        <span>{where}</span>
                      </span>
                    </span>
                    <span className="stream-go" aria-hidden="true"><Play /></span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
        {wall.length > 0 && (
          <div className="wall-bar" role="status">
            <span>
              {wall.length} of 4 on the wall: {wall.map((k) => channelById.get(k.split(".")[0]!)?.name).filter(Boolean).join(" · ")}
            </span>
            <span className="flex gap-3 items-center">
              <button type="button" className="srf-clear !text-[12.5px]" onClick={() => setWall([])}>clear</button>
              <a className="wall-go" href={`/watch?c=${wall.join(",")}`}>watch {wall.length > 1 ? "them together" : "it"} →</a>
            </span>
          </div>
        )}
        <p className="srf-hint mt-5">
          Straight from each broadcaster, asked every five minutes. {exact(d.total - live.length)} more in the catalogue are off air, or do not let other sites play their stream, and are left out. Some streams only play in the broadcaster's own country.
        </p>
      </Panel>
    </>
  );
}
