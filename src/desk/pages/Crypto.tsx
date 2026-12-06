import { WatchButton } from "../pins";
import { THIN } from "../format";
import { useMemo } from "react";
import { useFeed, type ChainData, type Coin, type CryptoData, type DefiData, type NewsData } from "../api";
import { ago, compact, compactUsd, exact, exactUsd, int, num, signed, usd } from "../format";
import { useLiveTicks } from "../live";
import Whales from "../Whales";
import { AreaChart, BarList, Delta, Donut, Kpi, LiveBadge, LiveFlow, LiveNumber, NewsList, Panel, Skeleton, SortTable, Spark, TweenNumber, Unavailable, type Column } from "../kit";

/**
 * Crypto & chain, read as close to the source as public data allows:
 * prices from the Coinbase Exchange order books, Bitcoin from a public node
 * (mempool.space), Ethereum from a public JSON-RPC node, DeFi totals from
 * DefiLlama's on-chain index, news from the publishers' own feeds.
 */
export default function Crypto() {
  const crypto = useFeed<CryptoData>("crypto");
  const chain = useFeed<ChainData>("chain");
  const defi = useFeed<DefiData>("defi");
  const news = useFeed<NewsData>("news", { wire: "crypto" });

  const coins = useMemo(() => crypto.data?.data.coins ?? [], [crypto.data]);
  const ch = chain.data?.data;
  const df = defi.data?.data;
  const btc = coins.find((c) => c.symbol === "BTC");
  const eth = coins.find((c) => c.symbol === "ETH");
  const liveIds = useMemo(() => coins.filter((c) => !c.stable).slice(0, 20).map((c) => c.id), [coins]);
  const { ticks, status } = useLiveTicks(liveIds.length ? liveIds : ["BTC-USD", "ETH-USD"]);
  const lb = ticks.get("BTC-USD");
  const le = ticks.get("ETH-USD");
  const priceOf = (c: Coin) => ticks.get(c.id)?.price ?? c.price;
  const chgOf = (c: Coin) => {
    const t = ticks.get(c.id);
    return t && t.open24h ? (t.price / t.open24h - 1) * 100 : c.h24;
  };

  const volumeShare = useMemo(() => {
    const total = crypto.data?.data.totalVolume ?? 0;
    if (!total) return [];
    const top = coins.slice(0, 6).map((c) => ({ label: c.symbol, value: (c.volumeUsd / total) * 100 }));
    const rest = 100 - top.reduce((s, x) => s + x.value, 0);
    return rest > 0.05 ? [...top, { label: "Everything else", value: rest }] : top;
  }, [coins, crypto.data]);

  const cols: Column<Coin>[] = [
    {
      key: "rank",
      label: "Market",
      sort: (c) => c.rank,
      render: (c) => (
        <span className="flex items-center gap-3">
          <WatchButton kind="coin" id={c.id} label={c.name} />
          <span className="font-mono text-[11px] text-foreground/50 w-6 text-right">{c.rank}</span>
          <span className="w-6 h-6 rounded-full grid place-items-center font-mono text-[9.5px] bg-[hsl(var(--gold-mid)/0.3)] border border-[hsl(var(--gold-hi)/0.4)]">
            {c.symbol.slice(0, 3)}
          </span>
          <span>
            <span className="srf-name-t">{c.name}</span>
            <span className="srf-end">{c.id}</span>
          </span>
        </span>
      ),
    },
    { key: "price", label: "Last", right: true, sort: (c) => priceOf(c), render: (c) => <span className="srf-strong"><LiveNumber value={priceOf(c)} format={exactUsd} /></span> },
    { key: "h1", label: "1h", right: true, sort: (c) => c.h1, render: (c) => <Delta value={c.h1} /> },
    { key: "h24", label: "24h", right: true, sort: (c) => chgOf(c), render: (c) => <>{c.volumeUsd < THIN && <span className="srf-dim text-[11px] mr-1.5" title="Under $1M traded in 24 hours: one trade can move it">thin</span>}<Delta value={chgOf(c)} /></> },
    { key: "d7", label: "7d", right: true, sort: (c) => c.d7, render: (c) => <Delta value={c.d7} /> },
    {
      key: "range",
      label: "24h range",
      right: true,
      sort: (c) => (c.low ? c.high / c.low - 1 : null),
      render: (c) => (
        <span className="srf-dim">
          {usd(c.low)} – {usd(c.high)}
        </span>
      ),
    },
    { key: "volumeUsd", label: "Volume 24h", right: true, sort: (c) => c.volumeUsd, render: (c) => exactUsd(c.volumeUsd) },
    {
      key: "spark",
      label: "Seven days",
      render: (c) =>
        c.spark.length ? (
          <span className="inline-block w-28">
            <Spark values={c.spark} trend={(c.d7 ?? 0) >= 0 ? "up" : "down"} className="!m-0 !w-28 !h-7" />
          </span>
        ) : (
          <span className="srf-dim">—</span>
        ),
    },
  ];

  const feeTiers = ch
    ? [
        { key: "fast", label: "Next block", value: ch.fees.fastestFee },
        { key: "half", label: "~30 minutes", value: ch.fees.halfHourFee },
        { key: "hour", label: "~1 hour", value: ch.fees.hourFee },
        { key: "eco", label: "Economy", value: ch.fees.economyFee },
        { key: "min", label: "Minimum", value: ch.fees.minimumFee },
      ]
    : [];

  return (
    <>
      <section className="srf-kpis six" aria-label="key figures">
        <Kpi i={1} label="Bitcoin · live" value={<LiveNumber value={lb?.price ?? btc?.price} format={exactUsd} />} foot={<><Delta value={btc ? chgOf(btc) : null} /> 24h · Coinbase</>} spark={lb && lb.series.length > 20 ? lb.series.map((p) => p[1]) : btc?.spark} trend={(btc?.d7 ?? 0) >= 0 ? "up" : "down"} live={!!lb} />
        <Kpi i={2} label="Ether · live" value={<LiveNumber value={le?.price ?? eth?.price} format={exactUsd} />} foot={<><Delta value={eth ? chgOf(eth) : null} /> 24h · Coinbase</>} spark={le && le.series.length > 20 ? le.series.map((p) => p[1]) : eth?.spark} trend={(eth?.d7 ?? 0) >= 0 ? "up" : "down"} live={!!le} />
        <Kpi i={3} label="Bitcoin issued" value={ch?.supply ? <LiveNumber value={ch.supply} format={(v) => exact(v, 2)} /> : "—"} foot={ch?.supply ? `${((ch.supply / 21e6) * 100).toFixed(2)}% of 21M` : "from block height"} />
        <Kpi i={4} label="Block height" value={ch?.blocks[0] ? <LiveNumber value={ch.blocks[0].height} format={(v) => exact(v)} /> : "—"} foot={ch?.blocks[0] ? `mined ${ago(ch.blocks[0].time * 1000)}` : "bitcoin"} />
        <Kpi i={5} label="Hashrate" value={ch?.hashrate ? <>{exact(ch.hashrate.current / 1e18, 2)}<span className="srf-u">EH/s</span></> : "—"} foot="network, 1-month" spark={ch?.hashrate?.series.map((p) => p[1])} trend="lit" />
        <Kpi
          i={6}
          label="Ethereum gas"
          value={ch?.eth?.baseFeeGwei != null ? <><LiveNumber value={ch.eth.baseFeeGwei} format={(v) => exact(v, v < 1 ? 6 : 3)} /><span className="srf-u">gwei</span></> : "—"}
          foot={ch?.eth ? `block ${int(ch.eth.height)} · ${ch.eth.txs} txs` : "Ethereum node"}
        />
      </section>

      <Panel
        i={2}
        pad={false}
        title="The 100 busiest markets"
        sub="Every USD order book on Coinbase Exchange, ranked by dollars traded in 24 hours. Refreshes each minute."
        actions={<span className="pr-6"><LiveBadge at={crypto.data?.at} fetching={crypto.isFetching} /></span>}
      >
        {crypto.isLoading ? (
          <div className="p-6"><Skeleton rows={12} /></div>
        ) : crypto.error ? (
          <div className="p-6"><Unavailable error={crypto.error} onRetry={crypto.refetch} /></div>
        ) : (
          <SortTable rows={coins} columns={cols} rowKey={(c) => c.id} initial={{ key: "rank", dir: 1 }} search={(c) => `${c.name} ${c.symbol}`} page={20} />
        )}
      </Panel>

      <div className="srf-cards2">
        {(["BTC-USD", "ETH-USD"] as const).map((id, k) => {
          const t = ticks.get(id);
          return (
            <Panel key={id} i={2 + k} title={<>{id.split("-")[0] === "BTC" ? "Bitcoin" : "Ether"}, <em className="text-[#CECDC3]">every second</em></>} sub="Each trade on the Coinbase book as it happens; the last five minutes." actions={<span className="text-[11px] font-mono uppercase tracking-[0.18em] text-foreground/60">{status === "live" ? "streaming" : status === "down" ? "reconnecting" : "connecting"}</span>}>
              <div className="flex items-baseline gap-4 mb-1 flex-wrap">
                <span className="font-display text-[34px] tracking-[-0.03em]"><LiveNumber value={t?.price} format={exactUsd} /></span>
                {t?.bid != null && t.ask != null && (
                  <span className="font-mono text-[12px] text-foreground/70">bid {exactUsd(t.bid)} · ask {exactUsd(t.ask)} · spread {exactUsd(t.ask - t.bid)}</span>
                )}
              </div>
              <LiveFlow series={t?.series ?? []} format={(v) => exact(v, v < 100 ? 2 : 0)} height={190} />
            </Panel>
          );
        })}
      </div>

      <div className="srf-cards3">
        <Panel i={3} title="Where the money trades" sub="Share of today's dollar volume across Coinbase USD books.">
          {volumeShare.length ? <Donut items={volumeShare} format={(v) => `${v.toFixed(1)}%`} center="largest share" centerValue={`${volumeShare[0].value.toFixed(1)}%`} /> : <Skeleton rows={6} />}
        </Panel>
        <Panel i={4} title="Bitcoin fees now" sub="From a public Bitcoin node: sat/vB to confirm within…" actions={<LiveBadge at={chain.data?.at} fetching={chain.isFetching} />}>
          {ch ? (
            <>
              <BarList items={feeTiers} format={(v) => `${v} sat/vB`} />
              <dl className="mt-5 grid grid-cols-2 gap-3 text-[13px]">
                <div className="rounded-xl border border-foreground/[0.14] bg-foreground/[0.04] p-3">
                  <dt className="eyebrow !text-[9.5px]">mempool</dt>
                  {/* a new block takes transactions out of the queue: the figure drains and refills */}
                  <dd key={ch.blocks[0]?.height} className="mt-1 font-display text-[20px] mempool-drain">{int(ch.mempool.count)}</dd>
                  <dd className="text-[11px] text-foreground/60">{compact(ch.mempool.vsize)} vB waiting</dd>
                </div>
                <div className="rounded-xl border border-foreground/[0.14] bg-foreground/[0.04] p-3">
                  <dt className="eyebrow !text-[9.5px]">next retarget</dt>
                  <dd className="mt-1 font-display text-[20px]">{ch.difficulty ? signed(ch.difficulty.difficultyChange) : "—"}</dd>
                  <dd className="text-[11px] text-foreground/60">{ch.difficulty ? `${int(ch.difficulty.remainingBlocks)} blocks · ${ch.difficulty.progressPercent.toFixed(0)}% through` : ""}</dd>
                </div>
              </dl>
            </>
          ) : chain.error ? (
            <Unavailable error={chain.error} onRetry={chain.refetch} />
          ) : (
            <Skeleton rows={6} />
          )}
        </Panel>
        <Panel i={5} title="Latest blocks" sub="Bitcoin, as they are mined.">
          {ch ? (
            <ol className="stagger">
              {ch.blocks.slice(0, 8).map((b, i) => (
                <li key={b.id} style={{ "--i": i } as React.CSSProperties} className="block-drop flex items-center justify-between py-2 border-b border-foreground/[0.1] last:border-0 text-[13px]">
                  <span>
                    <span className="font-mono text-[#CECDC3]">#{int(b.height)}</span>
                    <span className="block text-[11.5px] text-foreground/60">{b.pool ?? "unknown pool"}</span>
                  </span>
                  <span className="text-right">
                    <span className="font-mono">{int(b.txs)} txs</span>
                    <span className="block text-[11.5px] text-foreground/60">{ago(b.time * 1000)}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <Skeleton rows={8} />
          )}
        </Panel>
      </div>

      <Whales i={6} />

      <div className="grid gap-[18px] lg:grid-cols-[1.3fr_1fr]">
        <Panel i={6} title="Value locked in DeFi" sub="All chains, last twelve months — DefiLlama's index of on-chain contracts." actions={<LiveBadge at={defi.data?.at} fetching={defi.isFetching} />}>
          {df?.history.length ? (
            <AreaChart series={[{ label: "DeFi TVL", points: df.history.map(([t, v]) => [t * 1000, v]) }]} format={compactUsd} height={260} />
          ) : defi.error ? (
            <Unavailable error={defi.error} onRetry={defi.refetch} />
          ) : (
            <Skeleton rows={7} />
          )}
          {df && (
            <div className="mt-5">
              <p className="eyebrow mb-2">largest chains</p>
              <BarList items={df.chains.slice(0, 10).map((c) => ({ key: c.name, label: c.name, value: c.tvl, note: c.token ?? "" }))} format={compactUsd} />
            </div>
          )}
        </Panel>
        <Panel i={7} title="Crypto wire" sub={news.data ? `From ${news.data.data.via}.` : "From the publishers' own feeds."} actions={<LiveBadge at={news.data?.at} fetching={news.isFetching} />}>
          <NewsList items={news.data?.data.items} loading={news.isLoading} error={news.error} onRetry={news.refetch} limit={12} dense />
        </Panel>
      </div>
    </>
  );
}
