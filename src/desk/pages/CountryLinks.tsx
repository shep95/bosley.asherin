import { useFeed } from "../api";
import { ago } from "../format";
import { Panel } from "../kit";
import { toGov, toInfra } from "../links";

interface Election { date: string | null; month: string | null; year: number; iso2: string | null; what: string; url: string }
type Nation = { country: string; at: string; gov: number; abroad: number; share: number | null; host: string | null; dns: string | null; mail: string | null };

/** one country's other desks in one place: its vote, its government online, what that stands on */
export function Connected({ iso, name }: { iso: string; name: string }) {
  const votes = useFeed<{ elections: Election[] }>("elections");
  const world = useFeed<{ nations: Nation[] }>("infraworld");
  const mine = (votes.data?.data.elections ?? []).filter((e) => e.iso2 === iso).slice(0, 4);
  const n = world.data?.data.nations.find((x) => x.country === iso);
  return (
    <Panel i={5} title={`${name}, across the desk`} sub="Its votes, its government online and what that stands on, each linked to the desk with the full record.">
      <div className="grid gap-6 md:grid-cols-3 text-[13.5px]">
        <div>
          <p className="eyebrow mb-2">votes</p>
          {mine.length ? <ul className="grid gap-1">{mine.map((e) => <li key={`${e.what}${e.year}${e.date ?? ""}`}><a className="hover:underline" href={e.url} rel="noopener noreferrer">{e.what}</a> <span className="font-mono text-[11.5px] text-foreground/60">{e.date ?? `${e.month ?? ""} ${e.year}`}</span></li>)}</ul> : <p className="text-foreground/60">{votes.isLoading ? "reading…" : "No national vote on record this year or next."}</p>}
          <a className="side-more !ml-0 mt-2 inline-block" href="/global/elections">every nation's vote →</a>
        </div>
        <div>
          <p className="eyebrow mb-2">government online</p>
          {n ? <p>{n.gov} government sites mapped {ago(n.at)}; {n.share == null ? "none placed" : `${Math.round(n.share * 100)}% answer from networks registered abroad`}.</p> : <p className="text-foreground/60">{world.isLoading ? "reading…" : "Not mapped yet. Opening its map reads it now."}</p>}
          <a className="side-more !ml-0 mt-2 inline-block" href={toGov(iso)}>its government sites, and what changed →</a>
        </div>
        <div>
          <p className="eyebrow mb-2">what it stands on</p>
          {n ? <ul className="grid gap-1"><li>hosting: {n.host ?? "–"}</li><li>names: {n.dns ?? "–"}</li><li>mail: {n.mail ?? "–"}</li></ul> : <p className="text-foreground/60">{world.isLoading ? "reading…" : "Not mapped yet."}</p>}
          <a className="side-more !ml-0 mt-2 inline-block" href={toInfra(iso)}>the full map, to the backbones and owners →</a>
        </div>
      </div>
    </Panel>
  );
}
