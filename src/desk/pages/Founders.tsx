import { WatchButton } from "../pins";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useFeed, type NewsData } from "../api";
import { exactUsd, flag } from "../format";
import { LiveBadge, NewsList, Panel, Skeleton, Unavailable, usePointerGlow } from "../kit";

interface Founder {
  id: string;
  name: string;
  company: string;
  iso2: string | null;
  sector: string;
  worth: number;
  equity: number | null;
  other: number | null;
  liquid: null;
  holdings: { company: string; ticker: string; value: number }[];
  rank: number;
  basis: "forbes" | "stated";
  photo: boolean;
  picture?: string;
  credit: string | null;
}
interface FoundersData {
  people: Founder[];
  source: string;
}

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("");
/** $32.2 billion, $1.4 trillion: the size at a glance; the exact figure sits beside it. */
const short = (v: number) => (v >= 1e12 ? `$${(v / 1e12).toFixed(2)} trillion` : v >= 1e9 ? `$${(v / 1e9).toFixed(1)} billion` : `$${(v / 1e6).toFixed(0)} million`);

/** The person's photograph in a rounded square; their initials on gold when there is none. */
function Face({ f, size = 52 }: { f: Founder; size?: number }) {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size, borderRadius: Math.round(size * 0.28) };
  if (f.photo && !failed) {
    return <img className="face" src={f.picture ?? `/api/face?p=${f.id}`} alt="" width={size} height={size} loading="lazy" decoding="async" style={box} onError={() => setFailed(true)} />;
  }
  return (
    <span
      aria-hidden="true"
      className="face grid place-items-center font-display shrink-0"
      style={{ ...box, fontSize: size * 0.36, color: "#CECDC3", background: "#282726", border: "1px solid #343331" }}
    >
      {initials(f.name)}
    </span>
  );
}

/** The three ways to rank: all assets, listed shares only, everything outside listed shares. */
const ORDERS = [
  { id: "worth", label: "Net worth", of: (f: Founder) => f.worth as number | null },
  { id: "equity", label: "Equity wealth", of: (f: Founder) => f.equity },
  { id: "liquid", label: "Liquid wealth", of: (f: Founder) => (f.other != null && f.other > 0 ? f.other : null) },
] as const;
type Order = (typeof ORDERS)[number]["id"];

function Worth({ f, by }: { f: Founder; by: Order }) {
  const on = "text-[#CECDC3]";
  return (
    <span className="block text-[11.5px] text-foreground/70 mt-1 font-mono">
      <span className={by === "equity" ? on : ""}>equity {f.equity != null ? short(f.equity) : "not listed"}</span> <span className="text-foreground/40">/</span>{" "}
      <span className={by === "liquid" ? on : ""}>liquid {f.other != null && f.other > 0 ? `≤ ${short(f.other)}` : "n/a"}</span>
    </span>
  );
}

function FounderCard({ f, active, onPick, i, by, place }: { f: Founder; active: boolean; onPick: () => void; i: number; by: Order; place: number | null }) {
  const ref = usePointerGlow<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      onClick={onPick}
      aria-pressed={active}
      className={`pane p-3.5 text-left flex items-center gap-3 srf-reveal ${active ? "!border-[hsl(var(--gold-mid)/0.55)]" : ""}`}
      style={{ "--i": Math.min(i, 16) } as React.CSSProperties}
    >
      <Face f={f} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="text-[14px] text-foreground truncate">{f.name}</span>
          <span className="ml-auto text-[10.5px] font-mono text-[#CECDC3]">{place ?? "–"}</span>
        </span>
        <span className="block text-[12px] text-foreground/60 truncate">
          {f.iso2 ? `${flag(f.iso2)} ` : ""}
          {f.company}
        </span>
        <Worth f={f} by={by} />
      </span>
    </button>
  );
}

/**
 * One hundred founders: who they are, what their shares are worth, and the
 * news on each. Worth comes from Forbes' own real-time record; photographs
 * from Wikimedia Commons. What anyone holds in cash is published nowhere,
 * so "liquid" says so.
 */
export default function Founders() {
  const feed = useFeed<FoundersData>("founders");
  const [sector, setSector] = useState("all");
  const [find, setFind] = useState("");
  const [by, setBy] = useState<Order>("worth");
  const [whoId, setWhoId] = useState<string | null>(null);
  const [dense, setDense] = useState(false);
  const people = feed.data?.data.people ?? [];
  const who = people.find((p) => p.id === whoId) ?? null;
  const sectors = useMemo(() => [...new Set(people.map((p) => p.sector))].sort(), [people]);

  // each person's place in the chosen ranking, counted over the whole list; those with no figure for it come last, unplaced
  const places = useMemo(() => {
    const of = ORDERS.find((o) => o.id === by)!.of;
    const ranked = people.filter((f) => of(f) != null).sort((a, b) => of(b)! - of(a)!);
    return new Map(ranked.map((f, i) => [f.id, i + 1]));
  }, [people, by]);

  const list = useMemo(() => {
    const n = find.trim().toLowerCase();
    return people
      .filter((f) => (sector === "all" || f.sector === sector) && (!n || `${f.name} ${f.company}`.toLowerCase().includes(n)))
      .sort((a, b) => (places.get(a.id) ?? 1e6) - (places.get(b.id) ?? 1e6));
  }, [people, sector, find, places]);

  const wireNames = list.slice(0, 20).map((f) => `"${f.name}"`).join(" OR ");
  const wire = useFeed<NewsData>("news", { q: wireNames, w: "1d" }, !who && wireNames.length > 0);
  const person = useFeed<NewsData>("news", { q: who ? `"${who.name}"` : "", w: "7d" }, !!who);

  if (feed.isLoading) return <Skeleton rows={12} className="srf-card srf-pad" />;
  if (feed.error || !people.length) return <Panel><Unavailable error={feed.error} onRetry={feed.refetch} /></Panel>;

  return (
    <div className="grid gap-[18px] lg:grid-cols-[1fr_1.05fr] items-start">
      <div className="flex flex-col gap-[18px] min-w-0">
        <Panel i={1}>
          <div className="flex flex-wrap gap-3 items-center">
            <label className="srf-search flex-1">
              <Search />
              <span className="srf-sr">Find a founder</span>
              <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a founder or company" />
            </label>
            <span className="text-[12px] font-mono text-foreground/60">{list.length} / {people.length}</span>
          </div>
          <div className="srf-seg mt-3" role="group" aria-label="Rank by">
            {ORDERS.map((o) => (
              <button key={o.id} type="button" aria-pressed={by === o.id} onClick={() => setBy(o.id)}>
                {o.label}
              </button>
            ))}
          </div>
          <div className="srf-chips mt-3">
            <button type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={sector === "all"} onClick={() => setSector("all")}>
              All sectors
            </button>
            {sectors.map((s) => (
              <button key={s} type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={sector === s} onClick={() => setSector(s)}>
                {s}
              </button>
            ))}
          </div>
          <p className="srf-hint mt-3">
            Equity wealth is the dollar value of the listed shares each person holds. Liquid wealth is harder: no public record gives anyone's cash on its own. The nearest published figure is everything a person holds outside listed shares (cash, private companies and property together), so that is what this ranking uses, shown as an upper limit (≤). People with no figure on the record are listed last, unplaced. {feed.data?.data.source}.
          </p>
        </Panel>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12.5px] text-foreground/60">{list.length} founders</span>
          <div className="srf-seg" role="group" aria-label="how to show them">
            <button type="button" aria-pressed={!dense} onClick={() => setDense(false)}>cards</button>
            <button type="button" aria-pressed={dense} onClick={() => setDense(true)}>table</button>
          </div>
        </div>
        {dense ? (
          <Panel i={3} pad={false}>
            <div className="srf-xscroll">
              <table className="srf-table">
                <thead>
                  <tr><th scope="col">#</th><th scope="col">Founder</th><th scope="col">Company</th><th scope="col" className="text-right">Net worth</th><th scope="col" className="text-right">Listed equity</th><th scope="col">Sector</th></tr>
                </thead>
                <tbody>
                  {list.map((f) => (
                    <tr key={f.id} className={who?.id === f.id ? "is-active cursor-pointer" : "cursor-pointer"} onClick={() => setWhoId(who?.id === f.id ? null : f.id)}>
                      <td className="font-mono text-foreground/60">{places.get(f.id) ?? "—"}</td>
                      <td><WatchButton kind="founder" id={f.id} label={f.name} /> <button type="button" className="text-left" onClick={(e) => { e.stopPropagation(); setWhoId(who?.id === f.id ? null : f.id); }}>{f.iso2 ? `${flag(f.iso2)} ` : ""}{f.name}</button></td>
                      <td className="text-foreground/75">{f.company}</td>
                      <td className="text-right font-mono">{short(f.worth)}</td>
                      <td className="text-right font-mono">{f.equity != null ? short(f.equity) : "—"}</td>
                      <td className="text-foreground/60">{f.sector}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {list.map((f, i) => (
              <FounderCard key={f.id} f={f} i={i} by={by} place={places.get(f.id) ?? null} active={who?.id === f.id} onPick={() => setWhoId(who?.id === f.id ? null : f.id)} />
            ))}
          </div>
        )}
      </div>

      <div className="lg:sticky lg:top-36">
        {who ? (
          <Panel
            i={2}
            title={
              <span className="flex items-center gap-4">
                <Face f={who} size={72} />
                <span>
                  {who.name}
                  <span className="block text-[13px] font-sans text-foreground/65 tracking-normal mt-0.5">
                    {who.iso2 ? `${flag(who.iso2)} ` : ""}
                    {who.company} · {who.sector}
                  </span>
                </span>
              </span>
            }
            actions={
              <span className="flex items-center gap-2">
                <WatchButton kind="founder" id={who.id} label={who.name} />
                <button className="srf-clear" onClick={() => setWhoId(null)}>
                  all founders
                </button>
              </span>
            }
          >
            <dl className="worth">
              <div>
                <dt>Equity</dt>
                <dd>{who.equity != null ? <>{short(who.equity)} <span>{exactUsd(Math.round(who.equity))}</span></> : "no listed shares on the record"}</dd>
              </div>
              <div>
                <dt>Liquid</dt>
                <dd>{who.other != null && who.other > 0 ? <>≤ {short(who.other)} <span>cash, private companies and property together; cash alone is published by no one</span></> : <>n/a <span>cash in hand is published by no one</span></>}</dd>
              </div>
              {who.basis === "forbes" && (
                <div>
                  <dt>Net worth</dt>
                  <dd>{short(who.worth)} <span>Forbes' estimate, all assets</span></dd>
                </div>
              )}
            </dl>
            {who.holdings.length > 0 && (
              <p className="srf-hint">Listed holdings, largest first: {who.holdings.map((h) => `${h.company}${h.ticker ? ` (${h.ticker})` : ""}`).join(" · ")}.</p>
            )}
            <p className="srf-hint">
              {who.basis === "stated" ? "This figure is stated by Aureon. It is not from the Forbes record, and has not been checked against one." : "Figures from Forbes' real-time record."}
              {who.credit && (
                <>
                  {" "}
                  <a className="side-more !ml-0" href={who.credit} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">photograph: Wikimedia Commons ↗</a>
                </>
              )}
            </p>
            <div className="flex items-center justify-between mt-4 mb-1">
              <p className="srf-flabel !mb-0">In the news, last seven days</p>
              <LiveBadge at={person.data?.at} fetching={person.isFetching} />
            </div>
            <NewsList items={person.data?.data.items} loading={person.isLoading} error={person.error} onRetry={person.refetch} limit={12} />
          </Panel>
        ) : (
          <Panel i={2} title="The founders' wire" sub="Every story mentioning the founders in view, last 24 hours. Choose a person for their own file." actions={<LiveBadge at={wire.data?.at} fetching={wire.isFetching} />}>
            <NewsList items={wire.data?.data.items} loading={wire.isLoading} error={wire.error} onRetry={wire.refetch} limit={16} lead />
          </Panel>
        )}
      </div>
    </div>
  );
}
