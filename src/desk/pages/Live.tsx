import { useMemo, useState } from "react";
import { Play, Search } from "lucide-react";
import { useFeed } from "../api";
import { countryByIso } from "../catalog";
import { ago, exact, flag } from "../format";
import { Kpi, LiveBadge, Panel, Skeleton, Unavailable } from "../kit";
import { CHANNELS, SCOPES, type Channel, type Scope } from "../streams";

interface LiveStream {
  handle: string;
  id: string;
  title: string;
  viewers: number | null;
  since: string | null;
}
interface StreamsData {
  live: LiveStream[];
  checked: number;
}

const byHandle = new Map(CHANNELS.map((c) => [c.handle, c]));
const countryName = (iso: string) => countryByIso.get(iso)?.name ?? iso;

/**
 * Every newsroom on air right now, from worldwide networks to city stations.
 * A stream is listed only after the server has seen it broadcasting; the
 * preview frames come through this site, and nothing from YouTube loads
 * until a reader presses play (on the watch page).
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
        .map((s) => ({ ...s, ch: byHandle.get(s.handle) }))
        .filter((s): s is LiveStream & { ch: Channel } => !!s.ch),
    [feed.data],
  );
  const countries = useMemo(() => [...new Set(live.map((s) => s.ch.iso2))].sort((a, b) => countryName(a).localeCompare(countryName(b))), [live]);
  const shown = useMemo(() => {
    const needle = find.trim().toLowerCase();
    return live
      .filter((s) => (scope === "all" || s.ch.scope === scope) && (country === "all" || s.ch.iso2 === country))
      .filter((s) => !needle || `${s.ch.name} ${s.ch.place ?? ""} ${countryName(s.ch.iso2)} ${s.title}`.toLowerCase().includes(needle))
      .sort((a, b) => SCOPES.findIndex((x) => x.id === a.ch.scope) - SCOPES.findIndex((x) => x.id === b.ch.scope) || (b.viewers ?? 0) - (a.viewers ?? 0));
  }, [live, scope, country, find]);

  if (feed.isLoading) return <Skeleton rows={10} className="srf-card srf-pad" />;
  if (feed.error || !feed.data) return <Panel><Unavailable error={feed.error} onRetry={feed.refetch} /></Panel>;

  const watching = live.reduce((s, x) => s + (x.viewers ?? 0), 0);
  return (
    <>
      <section className="srf-kpis" aria-label="headline">
        <Kpi i={1} label="On air now" value={exact(live.length)} foot={`of ${exact(feed.data.data.checked)} newsrooms checked`} live />
        <Kpi i={2} label="Countries live" value={exact(countries.length)} foot="with a newsroom broadcasting" />
        <Kpi i={3} label="City & state stations" value={exact(live.filter((s) => s.ch.scope === "local").length)} foot="local newsrooms on air" />
        <Kpi i={4} label="Watching now" value={exact(watching)} foot="people, across every stream" />
      </section>

      <Panel
        i={5}
        title="Live newsrooms"
        sub="Only streams that are broadcasting this minute. Pick one to watch it here."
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
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((s) => {
              const where = s.ch.place ? `${s.ch.place}, ${countryName(s.ch.iso2)}` : countryName(s.ch.iso2);
              const href = `/watch?${new URLSearchParams({ v: s.id, n: s.ch.name, t: s.title, p: where })}`;
              return (
                <li key={s.id} className="relative">
                  <button
                    type="button"
                    className="stream-add"
                    aria-pressed={wall.includes(s.id)}
                    disabled={!wall.includes(s.id) && wall.length >= 4}
                    onClick={() => setWall((w) => (w.includes(s.id) ? w.filter((x) => x !== s.id) : [...w, s.id]))}
                  >
                    {wall.includes(s.id) ? "✓ on the wall" : "+ wall"}
                  </button>
                  <a href={href} className="stream group">
                    <span className="stream-shot">
                      <img src={`/api/thumb?v=${s.id}`} alt="" loading="lazy" decoding="async" width={320} height={180} />
                      <span className="stream-live">live</span>
                      <span className="stream-play" aria-hidden="true"><Play /></span>
                    </span>
                    <span className="stream-body">
                      <span className="stream-name">
                        <span aria-hidden="true">{flag(s.ch.iso2)}</span> {s.ch.name}
                        {s.ch.lang && <span className="srf-chip-n uppercase">{s.ch.lang}</span>}
                      </span>
                      <span className="stream-title">{s.title}</span>
                      <span className="stream-foot">
                        <span>{where}</span>
                        {s.viewers != null && <span>{exact(s.viewers)} watching</span>}
                        {s.since && <span>started {ago(s.since)}</span>}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
        {wall.length > 0 && (
          <div className="wall-bar" role="status">
            <span>
              {wall.length} of 4 on the wall: {wall.map((id) => live.find((x) => x.id === id)?.ch.name).filter(Boolean).join(" · ")}
            </span>
            <span className="flex gap-3 items-center">
              <button type="button" className="srf-clear !text-[12.5px]" onClick={() => setWall([])}>clear</button>
              <a className="wall-go" href={`/watch?${new URLSearchParams({ v: wall.join(","), n: wall.map((id) => live.find((x) => x.id === id)?.ch.name ?? "").join("|") })}`}>
                watch {wall.length > 1 ? "them together" : "it"} →
              </a>
            </span>
          </div>
        )}
        <p className="srf-hint mt-5">
          Add up to four to the wall to watch the same moment from different countries. Each newsroom's own official channel, checked every five minutes. {exact(feed.data.data.checked - live.length)} more in the catalogue are off air right now and appear here as soon as they go live.
        </p>
      </Panel>
    </>
  );
}
