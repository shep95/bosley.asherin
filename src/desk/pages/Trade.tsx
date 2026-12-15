import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useFeed, type NewsData } from "../api";
import { MARKETS } from "../catalog";
import { flag } from "../format";
import { Panel, Skeleton } from "../kit";
import { useSearchParams } from "../nav";
import { AssetTicket, Sheet } from "../Tickets";
import { local, money, type Quote, type SymbolHit } from "../trade";
import { WalletPill } from "../WalletPill";

/** Large companies on the world's exchanges, a place to start; search reaches any listed share. */
const STOCKS = ["AAPL", "MSFT", "NVDA", "AMZN", "7203.T", "6758.T", "2330.TW", "005930.KS", "0700.HK", "9988.HK", "RELIANCE.NS", "TCS.NS", "ASML.AS", "SAP.DE", "MC.PA", "NESN.SW", "SHEL.L", "HSBA.L", "PETR4.SA", "VALE3.SA", "BHP.AX", "2222.SR", "NPN.JO", "SHOP.TO"];
const COINS = ["BTC-USD", "ETH-USD", "SOL-USD", "XRP-USD", "BNB-USD", "DOGE-USD", "ADA-USD", "TRX-USD"];

function openNow(m: (typeof MARKETS)[number], now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: m.tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const h = Number(get("hour")) + Number(get("minute")) / 60;
  return !["Sat", "Sun"].includes(get("weekday")) && h >= m.open[0] && h < m.open[1];
}

function Row({ q, news, onPick }: { q: Quote; news: boolean; onPick: (q: Quote) => void }) {
  const ch = q.prev ? q.price / q.prev - 1 : null;
  return (
    <li>
      <button type="button" className="asset-row" onClick={() => onPick(q)}>
        <span className="min-w-0">
          <span className="asset-name">{q.name}{news && <span className="asset-news">in the news</span>}</span>
          <span className="asset-meta"><span className={`exdot ${q.open ? "is-open" : ""}`} aria-hidden="true" /> {q.symbol} · {q.kind === "crypto" ? "24/7" : q.exchange}</span>
        </span>
        <span className="asset-px font-mono">
          <span>{local(q.price, q.currency)}</span>
          <span className="text-[12px]">
            {ch != null && <span className={`move-pct ${ch < 0 ? "down" : "up"} !text-[12px]`}>{ch < 0 ? "▼" : "▲"}{Math.abs(ch * 100).toFixed(1)}%</span>}
            {q.currency !== "USD" && <span className="text-foreground/60"> · {money(q.price * q.usdPerUnit)}</span>}
          </span>
        </span>
        <span className="asset-go">Trade</span>
      </button>
    </li>
  );
}

/**
 * Paper trading in any share on any exchange the public feed carries, and in
 * coins around the clock, with the one play wallet. Each price is in its own
 * currency and in dollars; a closed exchange takes the order for its opening.
 */
export default function Trade() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "crypto" ? "crypto" : "stocks";
  const [typed, setTyped] = useState("");
  const [find, setFind] = useState("");
  const [ex, setEx] = useState<string | null>(null);
  const [pick, setPick] = useState<Quote | null>(null);
  const [want, setWant] = useState<string | null>(params.get("s"));
  const now = new Date();

  useEffect(() => {
    const id = window.setTimeout(() => setFind(typed.trim()), 350);
    return () => window.clearTimeout(id);
  }, [typed]);

  const list = useFeed<{ quotes: Quote[] }>("quote", { s: (tab === "crypto" ? COINS : STOCKS).join(",") });
  const hits = useFeed<{ hits: SymbolHit[] }>("symbols", { q: find }, find.length >= 1);
  const found = (hits.data?.data.hits ?? []).filter((h) => (tab === "crypto") === (h.kind === "crypto")).slice(0, 10);
  const foundQ = useFeed<{ quotes: Quote[] }>("quote", { s: found.map((h) => h.symbol).join(",") }, found.length > 0);
  // a ticker asked for by link (?s=7203.T) opens its ticket
  const one = useFeed<{ quotes: Quote[] }>("quote", { s: want ?? "" }, !!want);
  useEffect(() => {
    const q = one.data?.data.quotes[0];
    if (q && want) { setPick(q); setWant(null); }
  }, [one.data, want]);

  // which of these companies today's business and world headlines name
  const biz = useFeed<NewsData>("news", { wire: "business" });
  const world = useFeed<NewsData>("news", { wire: "world" });
  const heads = useMemo(() => [...(biz.data?.data.items ?? []), ...(world.data?.data.items ?? [])].map((n) => n.title.toLowerCase()).join(" \n "), [biz.data, world.data]);
  const named = (q: Quote) => {
    const first = q.name.toLowerCase().replace(/[,.].*$/, "").split(" ").filter((w) => w.length > 2 && !/^(the|inc|ltd|plc|corp|co|ag|sa|se|nv|group|holdings?|limited|company|industries|motor)$/.test(w))[0];
    return !!first && first.length > 3 && new RegExp(`\\b${first.replace(/[^\p{L}\p{N}]/gu, "")}\\b`, "u").test(heads);
  };

  const zone = ex ? MARKETS.find((m) => m.city === ex)?.tz : null;
  const base = (find ? foundQ.data?.data.quotes : list.data?.data.quotes) ?? [];
  const shown = [...base].filter((q) => !zone || q.tz === zone).sort((a, b) => Number(named(b)) - Number(named(a)));
  const loading = find ? hits.isLoading || foundQ.isLoading : list.isLoading;
  const tabTo = (t: string) => { const p = new URLSearchParams(params); if (t === "crypto") p.set("tab", "crypto"); else p.delete("tab"); setParams(p, { replace: true }); setEx(null); };

  return (
    <Panel i={1} title={<>Trade <em className="italic">anything</em></>} sub="Any share on any exchange, any coin, with $50 of play money kept on this device." actions={<WalletPill />}>
      <div className="srf-seg w-full mb-3" role="group" aria-label="what to trade">
        <button type="button" className="flex-1" aria-pressed={tab === "stocks"} onClick={() => tabTo("stocks")}>Stocks</button>
        <button type="button" className="flex-1" aria-pressed={tab === "crypto"} onClick={() => tabTo("crypto")}>Crypto</button>
        <a className="flex-1 text-center" href="/global/predictions">Predictions</a>
      </div>
      <label className="srf-search w-full mb-3">
        <Search />
        <span className="srf-sr">Search any company, ticker or coin</span>
        <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={tab === "crypto" ? "Any coin: name or symbol…" : "Any company or ticker, any country: Toyota, 7203.T, Reliance…"} />
      </label>

      {tab === "stocks" && !find && (
        <div className="mb-3">
          <p className="srf-flabel">exchanges right now · tap one to see its companies</p>
          <div className="srf-chips">
            {MARKETS.map((m) => (
              <button key={m.city} type="button" className="srf-chip" aria-pressed={ex === m.city} onClick={() => setEx(ex === m.city ? null : m.city)}>
                <span className={`exdot ${openNow(m, now) ? "is-open" : ""}`} aria-hidden="true" /> {flag(m.iso)} {m.city}
              </button>
            ))}
          </div>
          <p className="srf-hint !mt-2"><span className="exdot is-open" aria-hidden="true" /> open · <span className="exdot" aria-hidden="true" /> closed: an order placed now fills at its next opening price.</p>
        </div>
      )}

      {loading && !shown.length ? (
        <Skeleton rows={8} />
      ) : shown.length ? (
        <ul className="asset-list">{shown.map((q) => <Row key={q.symbol} q={q} news={named(q)} onPick={setPick} />)}</ul>
      ) : (
        <p className="srf-hint">{find ? "Nothing listed matches. Try the company's name in English, or its ticker." : ex ? "No company from this exchange is on the starter list: search for one by name." : "Prices are not answering right now."}</p>
      )}
      <p className="srf-hint">
        Prices from Yahoo Finance's public feeds, often 15–20 minutes behind as each exchange allows. Each is shown in its own currency and in dollars at the feed's rate, so a currency move changes a holding's dollar worth too. Fractions of a share are fine.
      </p>
      <Sheet open={!!pick} onClose={() => setPick(null)} label="paper trade">
        {pick && <AssetTicket key={pick.symbol} q={pick} onClose={() => setPick(null)} />}
      </Sheet>
    </Panel>
  );
}
