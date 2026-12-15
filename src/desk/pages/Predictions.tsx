import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useFeed } from "../api";
import { LiveBadge, Panel, Skeleton, Unavailable } from "../kit";
import { useSearchParams } from "../nav";
import { OddsList } from "../Odds";
import { CATEGORIES, VENUE_NAME, type PredictionsData, type Venue } from "../predict";
import { WalletPill } from "../WalletPill";

const PAGE = 40;

/**
 * Every open prediction market on three venues, in one list: search it, pick
 * a topic, sort by money, by today's move or by what closes soonest. Small
 * markets (too little behind them to mean much) wait behind one button.
 */
export default function Predictions() {
  const [params, setParams] = useSearchParams();
  const [typed, setTyped] = useState(params.get("q") ?? "");
  const q = params.get("q") ?? "";
  const cat = params.get("cat") ?? "";
  const venue = params.get("venue") ?? "";
  const sort = params.get("sort") ?? "vol";
  const small = params.get("small") === "1";
  const [pages, setPages] = useState(1);
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    setParams(p, { replace: true });
    setPages(1);
  };
  // the search box asks once typing pauses, not on every letter
  useEffect(() => {
    const id = window.setTimeout(() => { if (typed.trim() !== q) set("q", typed.trim()); }, 350);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);

  const ask = { q, cat, venue, sort, ...(small ? { small: "1" } : {}), limit: String(PAGE * pages) };
  const feed = useFeed<PredictionsData>("predictions", ask);
  const d = feed.data?.data;

  return (
    <Panel
      i={1}
      title={<>Every <em className="italic">market</em></>}
      sub={d ? `${d.all.toLocaleString("en-US")} open questions across ${d.venues.filter((v) => v.ok).map((v) => VENUE_NAME[v.venue]).join(", ")}.${d.venues.some((v) => !v.ok) ? ` ${d.venues.filter((v) => !v.ok).map((v) => VENUE_NAME[v.venue]).join(", ")} is not answering right now; its last list is shown.` : ""}` : "Polymarket, Kalshi and Manifold, side by side."}
      actions={<span className="flex items-center gap-3"><WalletPill /><LiveBadge at={feed.data?.at} fetching={feed.isFetching} /></span>}
    >
      <label className="srf-search w-full mb-3">
        <Search />
        <span className="srf-sr">Search every prediction market</span>
        <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={d ? `Search ${d.all.toLocaleString("en-US")} markets…` : "Search every market…"} />
      </label>
      <div className="srf-chips srf-xscroll mb-3" role="group" aria-label="topic">
        <button type="button" className="srf-chip" aria-pressed={!cat} onClick={() => set("cat", "")}>All</button>
        {CATEGORIES.map((c) => (
          <button key={c} type="button" className="srf-chip" aria-pressed={cat === c} onClick={() => set("cat", cat === c ? "" : c)}>
            {c} {d?.cats[c] != null && <span className="srf-chip-n">{d.cats[c]!.toLocaleString("en-US")}</span>}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <div className="srf-seg" role="group" aria-label="order">
          {[["vol", "most traded"], ["move", "biggest moves"], ["ends", "closing soonest"]].map(([k, label]) => (
            <button key={k} type="button" aria-pressed={sort === k} onClick={() => set("sort", k === "vol" ? "" : k!)}>{label}</button>
          ))}
        </div>
        <label className="srf-search !h-9 !w-auto">
          <span className="srf-sr">Venue</span>
          <select value={venue} onChange={(e) => set("venue", e.target.value)}>
            <option value="">all three venues</option>
            {(Object.keys(VENUE_NAME) as Venue[]).map((v) => <option key={v} value={v}>{VENUE_NAME[v]}</option>)}
          </select>
        </label>
      </div>

      {feed.isLoading && !d ? (
        <Skeleton rows={10} />
      ) : feed.error && !d ? (
        <Unavailable error={feed.error} onRetry={feed.refetch} />
      ) : d && d.markets.length ? (
        <>
          <OddsList markets={d.markets} />
          {d.total > d.markets.length && (
            <button type="button" className="srf-chip mt-3 w-full justify-center" onClick={() => setPages(pages + 1)}>
              show {Math.min(PAGE, d.total - d.markets.length)} more of {d.total.toLocaleString("en-US")}
            </button>
          )}
        </>
      ) : (
        <p className="srf-hint">Nothing matches. Try fewer words, another topic, or include the small markets.</p>
      )}
      {d && d.hidden > 0 && (
        <div className="odds-hidden">
          <p>{d.hidden.toLocaleString("en-US")} small markets hidden: under $1,000 traded, or fewer than 25 people on Manifold. Small markets are easy to push around.</p>
          <button type="button" className="srf-chip" onClick={() => set("small", "1")}>Show them</button>
        </div>
      )}
      {small && <button type="button" className="srf-clear mt-3" onClick={() => set("small", "")}>hide the small markets again</button>}
      <p className="srf-hint">
        Odds are what people are betting, not what will happen. Bets on someone's death are left out. Polymarket trades in dollars, Kalshi in contracts that pay at most $1, Manifold in play money.
        Yes and No here buy with Bosley's play money only; each market links to its venue.
      </p>
    </Panel>
  );
}
