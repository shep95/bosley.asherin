import { THIN } from "./format";
import { Link } from "./nav";
import { useFeed, type CryptoData, type FxData } from "./api";
import { exactUsd, num, signed } from "./format";
import { useLiveTicks } from "./live";

const FX = ["EUR", "GBP", "JPY", "CNY", "CHF", "INR", "BRL", "AUD"];

/**
 * The live ribbon under the masthead: the top coins and the dollar against
 * major currencies, scrolling slowly, pausing under the pointer. It shares
 * its query cache with the desks, so it never makes an extra request.
 */
export default function MarketTicker() {
  const crypto = useFeed<CryptoData>("crypto");
  const fx = useFeed<FxData>("fx");

  const top = (crypto.data?.data.coins ?? []).filter((x) => !x.stable && x.volumeUsd >= THIN).slice(0, 12);
  const { ticks } = useLiveTicks(top.length ? top.map((c) => c.id) : ["BTC-USD", "ETH-USD"]);
  const items: { k: string; label: string; value: string; delta?: number | null }[] = [];
  for (const c of top) {
    const t = ticks.get(c.id);
    items.push({ k: c.id, label: c.symbol, value: exactUsd(t?.price ?? c.price), delta: t && t.open24h ? (t.price / t.open24h - 1) * 100 : c.h24 });
  }
  for (const code of FX) {
    const r = fx.data?.data.rates[code];
    if (r) items.push({ k: code, label: `USD/${code}`, value: num(r, r > 100 ? 1 : 4) });
  }

  if (!items.length) {
    return (
      <div className="border-b border-foreground/[0.06] h-9 flex items-center">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 w-full flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.2em] text-foreground/35">
          <span className="live-dot" />
          {crypto.isError && fx.isError ? "markets ribbon offline · retrying" : "connecting to markets"}
        </div>
      </div>
    );
  }

  const run = [...items, ...items];
  return (
    <div className="ticker relative border-b border-foreground/[0.06] h-9 overflow-hidden bg-[rgb(16_15_15/0.5)] backdrop-blur-xl [mask-image:linear-gradient(90deg,transparent,black_6%,black_94%,transparent)]">
      <Link to="/global/crypto" className="ticker-track h-full items-center" style={{ "--ticker-dur": `${items.length * 4.5}s` } as React.CSSProperties}>
        {run.map((it, i) => (
          <span key={`${it.k}-${i}`} className="inline-flex items-center gap-2 px-5 font-mono text-[11.5px] whitespace-nowrap">
            <span className="text-foreground/70">{it.label}</span>
            <span className="text-foreground/90">{it.value}</span>
            {it.delta != null && <span style={{ color: it.delta >= 0 ? "#879A39" : "#D14D41" }}>{signed(it.delta)}</span>}
            <span className="text-foreground/15 pl-3">◆</span>
          </span>
        ))}
      </Link>
    </div>
  );
}
