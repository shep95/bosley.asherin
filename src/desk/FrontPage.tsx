import { useMemo } from "react";
import { useFeed, type CryptoData, type FxData } from "./api";
import { Brief } from "./Pulse";
import { Stories } from "./Stories";
import { Delta, Kpi, LiveNumber } from "./kit";
import { exact, exactUsd } from "./format";
import { useLiveTicks } from "./live";
import { MyDesk } from "./pins";

interface PulseData {
  markets: { name: string; last: number; change: number; day: string }[];
}

/**
 * The front page: the gist of the world on one screen. Four market figures,
 * the sixty-second briefing and the three stories carried most widely, each
 * a doorway into its full desk. The writing follows below, on the page itself.
 */
export default function FrontPage() {
  const crypto = useFeed<CryptoData>("crypto");
  const fx = useFeed<FxData>("fx");
  const pulse = useFeed<PulseData>("pulse");
  const { ticks } = useLiveTicks(["BTC-USD"]);
  const lb = ticks.get("BTC-USD");
  const btc = crypto.data?.data.coins.find((c) => c.symbol === "BTC");
  const eurusd = fx.data?.data.rates.EUR ? 1 / fx.data.data.rates.EUR : null;
  const eurSeries = fx.data?.data.series.EUR ?? [];
  // the two stock benchmarks that moved most today, from the briefing's own figures
  const moved = useMemo(() => [...(pulse.data?.data.markets ?? [])].sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 2), [pulse.data]);
  const chg = lb && lb.open24h ? (lb.price / lb.open24h - 1) * 100 : btc?.h24;

  return (
    <div className="front max-w-[1320px] mx-auto px-4 sm:px-8 pt-2">
      <div className="front-head">
        <div>
          <p className="srf-eyebrow"><span className="live-dot" /> today, live</p>
          <h2 className="desk-title">The world, <em>right now</em></h2>
        </div>
        <a href="/global" className="front-open">open the global desk →</a>
      </div>

      <section aria-label="markets" className="srf-kpis mt-4">
        {/* two places are always held for the day's biggest market moves, so nothing jumps when they arrive */}
        {[0, 1].map((k) => {
          const m = moved[k];
          return m ? (
            <Kpi key={m.name} i={k + 1} label={m.name} value={exact(m.last, m.last < 100 ? 2 : 0)} foot={<><Delta value={m.change * 100} /> {m.day}</>} />
          ) : (
            <Kpi key={`wait${k}`} i={k + 1} label="market move" value="—" foot="reading the benchmarks…" />
          );
        })}
        <Kpi i={3} label="Bitcoin · live" value={<LiveNumber value={lb?.price ?? btc?.price} format={exactUsd} />} foot={<><Delta value={chg} /> 24h</>} live={!!lb} />
        <Kpi
          i={4}
          label="EUR / USD"
          value={eurusd ? exact(eurusd, 4) : "—"}
          foot={eurSeries.length > 1 ? <><Delta value={((1 / eurSeries[eurSeries.length - 1]![1]) / (1 / eurSeries[0]![1]) - 1) * 100} /> 90 days · ECB</> : "ECB reference"}
        />
      </section>

      <MyDesk />

      <div className="front-grid">
        <Brief i={5} />
        <Stories limit={3} more={<a className="srf-clear" href="/global#stories">all stories →</a>} />
      </div>
    </div>
  );
}
