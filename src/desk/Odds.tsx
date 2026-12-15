import { useState } from "react";
import { useFeed } from "./api";
import { LiveBadge, Panel, Skeleton } from "./kit";
import { Link } from "./nav";
import { chance, cents, points, traded, VENUE_NAME, type Market, type PredictionsData } from "./predict";
import { betPrice } from "./trade";
import { BetTicket, Sheet } from "./Tickets";

/** One market: the question, the crowd's chance, its move today, and Yes / No to bet with play money. */
export function OddsRow({ m, onBet }: { m: Market; onBet: (m: Market, side: "yes" | "no") => void }) {
  const move = points(m.day);
  return (
    <li className="odds-row">
      <button type="button" className="odds-main" onClick={() => onBet(m, "yes")}>
        <span className="odds-meta">{m.cat} · {VENUE_NAME[m.venue]} · {traded(m)}</span>
        <span className="odds-q">{m.q}</span>
        {move && <span className={`odds-move move-pct ${m.day! < 0 ? "down" : "up"}`}>{move} today</span>}
      </button>
      <span className="odds-pct font-mono" aria-label={`${chance(m.yes)} chance of yes`}>{chance(m.yes)}</span>
      <span className="odds-bets">
        <button type="button" className="bet-yes" onClick={() => onBet(m, "yes")} aria-label={`bet yes at ${cents(betPrice(m, "yes", "buy"))}`}>Yes {cents(betPrice(m, "yes", "buy"))}</button>
        <button type="button" className="bet-no" onClick={() => onBet(m, "no")} aria-label={`bet no at ${cents(betPrice(m, "no", "buy"))}`}>No {cents(betPrice(m, "no", "buy"))}</button>
      </span>
    </li>
  );
}

/** A list of markets with one shared bet ticket. */
export function OddsList({ markets }: { markets: Market[] }) {
  const [bet, setBet] = useState<{ m: Market; side: "yes" | "no" } | null>(null);
  return (
    <>
      <ul className="odds-list">{markets.map((m) => <OddsRow key={m.id} m={m} onBet={(m, side) => setBet({ m, side })} />)}</ul>
      <Sheet open={!!bet} onClose={() => setBet(null)} label="paper bet">
        {bet && <BetTicket key={`${bet.m.id}${bet.side}`} m={bet.m} side={bet.side} onClose={() => setBet(null)} />}
      </Sheet>
    </>
  );
}

/** What the crowd expects on today's stories: markets whose questions name the stories' places and words. */
export function CrowdPanel({ i, terms }: { i: number; terms: string[] }) {
  const list = [...new Set(terms.map((t) => t.toLowerCase()))].slice(0, 16);
  const feed = useFeed<PredictionsData>("predictions", list.length ? { for: list.join(","), limit: "6" } : { limit: "6" });
  const markets = feed.data?.data.markets ?? [];
  if (feed.isLoading) return <Skeleton rows={4} className="srf-card srf-pad" />;
  if (!markets.length) return null;
  return (
    <Panel
      i={i}
      title={<>What the crowd <em className="italic">expects</em></>}
      sub="Prediction markets on today's stories, from Polymarket, Kalshi and Manifold. Odds are what people are betting, not what will happen."
      actions={<span className="flex items-center gap-3"><LiveBadge at={feed.data?.at} fetching={feed.isFetching} /><Link to="/global/predictions" className="srf-clear">all predictions →</Link></span>}
    >
      <OddsList markets={markets} />
      <p className="srf-hint">Yes and No buy with play money only. Each market links to the venue itself.</p>
    </Panel>
  );
}
