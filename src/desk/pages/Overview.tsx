import { MyDesk } from "../pins";
import { Pulse } from "../Pulse";
import { Stories } from "../Stories";
import { lazy, Suspense, useMemo } from "react";
import { Link } from "../nav";
import { ArrowUpRight } from "lucide-react";
import { useFeed, type ChainData, type CryptoData, type DefiData, type FxData, type NewsData } from "../api";
import { compactUsd, exact, exactUsd, int, num, signed, usd } from "../format";
import { useLiveTicks } from "../live";
import { AreaChart, Delta, Kpi, LiveBadge, LiveFlow, LiveNumber, NewsList, Panel, TweenNumber, Unavailable, Skeleton, usePointerGlow } from "../kit";
import { DESKS } from "../desks";

const WorldMap = lazy(() => import("../WorldMap"));

function DeskCard({ to, label, blurb, i }: { to: string; label: string; blurb: string; i: number }) {
  const ref = usePointerGlow<HTMLAnchorElement>();
  return (
    <Link ref={ref} to={to} className="pane p-5 block srf-reveal" style={{ "--i": i } as React.CSSProperties}>
      <p className="flex items-center justify-between text-[11px] uppercase tracking-[0.22em] text-[#CECDC3]">
        desk {String(i + 1).padStart(2, "0")} <ArrowUpRight className="w-4 h-4 text-foreground/40" />
      </p>
      <p className="mt-3 font-display text-[22px] leading-tight tracking-[-0.02em]">{label}</p>
      <p className="mt-2 text-[13px] text-foreground/50 leading-relaxed">{blurb}</p>
    </Link>
  );
}

export default function Overview() {
  const crypto = useFeed<CryptoData>("crypto");
  const chain = useFeed<ChainData>("chain");
  const fx = useFeed<FxData>("fx");
  const defi = useFeed<DefiData>("defi");
  const world = useFeed<NewsData>("news", { wire: "world" });
  const money = useFeed<NewsData>("news", { wire: "business" });
  const tech = useFeed<NewsData>("news", { wire: "tech" });
  const chainNews = useFeed<NewsData>("news", { wire: "crypto" });

  const coins = useMemo(() => crypto.data?.data.coins ?? [], [crypto.data]);
  const btc = coins.find((c) => c.symbol === "BTC");
  const eth = coins.find((c) => c.symbol === "ETH");
  const ethChain = chain.data?.data.eth;
  // trades from the exchange, folded into one update per second
  const { ticks, status } = useLiveTicks(["BTC-USD", "ETH-USD"]);
  const lb = ticks.get("BTC-USD");
  const le = ticks.get("ETH-USD");
  const chg = (t?: { price: number; open24h: number }) => (t && t.open24h ? (t.price / t.open24h - 1) * 100 : null);
  const liveSpark = (t?: { series: [number, number][] }, fallback?: number[]) => (t && t.series.length > 20 ? t.series.map((p) => p[1]) : fallback);
  const eurSeries = fx.data?.data.series.EUR ?? [];
  const eurusd = fx.data?.data.rates.EUR ? 1 / fx.data.data.rates.EUR : null;

  const movers = useMemo(() => {
    const ranked = coins.filter((c) => c.h24 != null && !c.stable && c.rank <= 50).sort((a, b) => (b.h24 ?? 0) - (a.h24 ?? 0));
    return { up: ranked.slice(0, 5), down: ranked.slice(-5).reverse() };
  }, [coins]);

  const btcPoints = useMemo<[number, number][]>(() => {
    if (!btc?.spark.length) return [];
    const end = Date.now();
    const step = (7 * 86_400_000) / (btc.spark.length - 1);
    return btc.spark.map((v, i) => [end - (btc.spark.length - 1 - i) * step, v]);
  }, [btc]);

  return (
    <>
      <MyDesk />
      <Suspense fallback={<Skeleton rows={8} className="srf-card srf-pad" />}>
        <WorldMap />
      </Suspense>
      <section aria-label="key figures" className="srf-kpis six">
        <Kpi
          i={1}
          label="Ethereum gas"
          value={ethChain?.baseFeeGwei != null ? <><LiveNumber value={ethChain.baseFeeGwei} format={(v) => exact(v, v < 1 ? 6 : 3)} /><span className="srf-u">gwei</span></> : "—"}
          foot={ethChain ? <>block <LiveNumber value={ethChain.height} format={(v) => exact(v)} /> · {Math.round(ethChain.utilization * 100)}% full</> : "read from an Ethereum node"}
        />
        <Kpi i={2} label="Bitcoin · live" value={<LiveNumber value={lb?.price ?? btc?.price} format={exactUsd} />} foot={<><Delta value={chg(lb) ?? btc?.h24} /> 24h</>} spark={liveSpark(lb, btc?.spark)} trend={(chg(lb) ?? btc?.d7 ?? 0) >= 0 ? "up" : "down"} live={!!lb} />
        <Kpi i={3} label="Ether · live" value={<LiveNumber value={le?.price ?? eth?.price} format={exactUsd} />} foot={<><Delta value={chg(le) ?? eth?.h24} /> 24h</>} spark={liveSpark(le, eth?.spark)} trend={(chg(le) ?? eth?.d7 ?? 0) >= 0 ? "up" : "down"} live={!!le} />
        <Kpi
          i={4}
          label="BTC next-block fee"
          value={chain.data ? <><LiveNumber value={chain.data.data.fees.fastestFee} format={(v) => exact(v, v < 10 ? 2 : 0)} /><span className="srf-u">sat/vB</span></> : "—"}
          foot={chain.data ? <><LiveNumber value={chain.data.data.mempool.count} format={(v) => exact(v)} /> txs waiting</> : "mempool"}
        />
        <Kpi
          i={5}
          label="EUR / USD"
          value={eurusd ? exact(eurusd, 5) : "—"}
          foot={eurSeries.length > 1 ? <><Delta value={((1 / eurSeries[eurSeries.length - 1][1]) / (1 / eurSeries[0][1]) - 1) * 100} /> 90 days · ECB</> : "ECB reference"}
          spark={eurSeries.map((p) => 1 / p[1])}
          trend="lit"
        />
        <Kpi i={6} label="DeFi value locked" value={<TweenNumber value={defi.data?.data.totalTvl} format={exactUsd} />} foot={defi.data ? `≈ ${compactUsd(defi.data.data.totalTvl)} · all chains` : "all chains"} spark={defi.data?.data.history.map((h) => h[1])} trend="lit" />
      </section>

      <Pulse />
      <Stories />

      <div className="grid gap-[18px] lg:grid-cols-[1.35fr_1fr]">
        <Panel i={2} title="Top of the wire" sub={world.data ? `Straight from ${world.data.data.via}.` : "Straight from the newsrooms' own feeds."} actions={<LiveBadge at={world.data?.at} fetching={world.isFetching} />}>
          <NewsList items={world.data?.data.items} loading={world.isLoading} error={world.error} onRetry={world.refetch} limit={9} lead />
        </Panel>
        <Panel i={3} title="Bitcoin, seven days" sub="Every trade on the Coinbase BTC-USD book, one point a second, last five minutes; then the week in hourly closes." actions={<LiveBadge at={crypto.data?.at} fetching={crypto.isFetching} />}>
          <div className="flex items-baseline justify-between gap-3 mb-1">
            <span className="font-display text-[30px] tracking-[-0.03em]"><LiveNumber value={lb?.price ?? btc?.price} format={exactUsd} /></span>
            <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-foreground/60">{status === "live" ? "streaming" : status === "down" ? "reconnecting" : "connecting"}</span>
          </div>
          <LiveFlow series={lb?.series ?? []} format={(v) => exact(v, 0)} height={200} />
          <p className="eyebrow mt-4 mb-1">seven days</p>
          {btcPoints.length ? (
            <AreaChart
              series={[{ label: "Bitcoin", points: btcPoints }]}
              format={(v) => compactUsd(v)}
              xFormat={(t) => new Date(t).toLocaleDateString("en-US", { weekday: "short", hour: "numeric" })}
              height={180}
            />
          ) : crypto.error ? (
            <Unavailable error={crypto.error} onRetry={crypto.refetch} />
          ) : (
            <Skeleton rows={6} />
          )}
          <div className="mt-5 grid grid-cols-2 gap-4">
            {(["up", "down"] as const).map((k) => (
              <div key={k}>
                <p className="eyebrow mb-2">{k === "up" ? "leading" : "lagging"} · 24h</p>
                <ul className="space-y-1.5">
                  {movers[k].map((c) => (
                    <li key={c.id} className="flex items-center justify-between text-[13px]">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-4 h-4 rounded-full grid place-items-center text-[8px] font-mono bg-[hsl(var(--gold-mid)/0.35)] text-foreground">{c.symbol[0]}</span>
                        <span className="truncate text-foreground/75">{c.symbol}</span>
                      </span>
                      <span className={`font-mono text-[12px] ${k === "up" ? "srf-good" : "srf-bad"}`}>{signed(c.h24)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="srf-cards3">
        <Panel i={4} title="Money" sub="Economies, markets and central banks." actions={<Link to="/global/banks" className="srf-clear">banks desk →</Link>}>
          <NewsList items={money.data?.data.items} loading={money.isLoading} error={money.error} onRetry={money.refetch} limit={7} dense />
        </Panel>
        <Panel i={5} title="Technology" sub="AI, chips and the companies building them." actions={<Link to="/global/technology" className="srf-clear">tech desk →</Link>}>
          <NewsList items={tech.data?.data.items} loading={tech.isLoading} error={tech.error} onRetry={tech.refetch} limit={7} dense />
        </Panel>
        <Panel i={6} title="Chains" sub="Bitcoin, Ethereum and the rest of the ledger." actions={<Link to="/global/crypto" className="srf-clear">crypto desk →</Link>}>
          <NewsList items={chainNews.data?.data.items} loading={chainNews.isLoading} error={chainNews.error} onRetry={chainNews.refetch} limit={7} dense />
        </Panel>
      </div>

      <section aria-label="all desks" className="grid gap-[14px] sm:grid-cols-2 lg:grid-cols-4">
        {DESKS.slice(1).filter((d) => !d.hidden).map((d, i) => (
          <DeskCard key={d.to} to={d.to} label={d.label} blurb={d.blurb} i={i} />
        ))}
        <DeskCard to="/" label="The writing" blurb="Essays and the conversation under them. Anonymous, no accounts, free to read." i={7} />
      </section>
    </>
  );
}
