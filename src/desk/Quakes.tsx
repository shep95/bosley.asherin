import { useFeed } from "./api";
import { ago, exact } from "./format";
import { LiveBadge, Panel, Skeleton } from "./kit";

interface Quake { id: string; mag: number; place: string; time: string; url: string; tsunami: boolean; alert: string | null; felt: number | null; depthKm: number }
interface QuakeData { significant: Quake[]; strongToday: number; strongest: Quake | null; source: string }

/** The earth this week: the U.S. Geological Survey's significant earthquakes, newest first. */
export function Quakes({ i = 6 }: { i?: number }) {
  const feed = useFeed<QuakeData>("quakes");
  const d = feed.data?.data;
  if (feed.isLoading) return <Skeleton rows={5} className="srf-card srf-pad" />;
  if (!d) return null;
  return (
    <Panel
      i={i}
      title={<>The earth, <em className="italic">this week</em></>}
      sub={`${d.strongToday} earthquakes of magnitude 4.5 or more in the last day${d.strongest ? `, the strongest ${exact(d.strongest.mag, 1)} ${d.strongest.place}` : ""}. Significant ones this week:`}
      actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} />}
      source={d.source}
    >
      {d.significant.length ? (
        <ul className="grid gap-1">
          {d.significant.slice(0, 8).map((q) => (
            <li key={q.id}>
              <a className="quake-row" href={q.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">
                <span className={`quake-mag${q.mag >= 7 ? " is-major" : q.mag >= 6 ? " is-strong" : ""}`}>{exact(q.mag, 1)}</span>
                <span className="min-w-0">
                  <span className="block text-[14px] text-foreground truncate">{q.place}</span>
                  <span className="block text-[12px] text-foreground/60">
                    {ago(q.time)} · {exact(q.depthKm, 0)} km deep{q.felt ? ` · felt by ${exact(q.felt)} who reported it` : ""}{q.tsunami ? " · tsunami bulletin issued" : ""}{q.alert ? ` · ${q.alert} alert` : ""}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13.5px] text-foreground/70">No significant earthquake this week.</p>
      )}
    </Panel>
  );
}
