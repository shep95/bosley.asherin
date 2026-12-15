import { useState } from "react";
import { useWalletLive } from "../holdings";
import { Panel, Skeleton } from "../kit";
import { chance, cents, type Market } from "../predict";
import { AssetTicket, BetTicket, Sheet } from "../Tickets";
import { act, cancel, local, money, qtyText, resetWallet, signedMoney, START, worth, type Holding, type Kind, type Quote } from "../trade";

const KINDS: { kind: Kind; label: string; tone: string }[] = [
  { kind: "stock", label: "Stocks", tone: "var(--srf-ink)" },
  { kind: "crypto", label: "Crypto", tone: "var(--srf-ink-3)" },
  { kind: "pred", label: "Predictions", tone: "var(--srf-accent)" },
];

function Change({ v }: { v: number }) {
  return <span className={`move-pct ${v < -0.004 ? "down" : v > 0.004 ? "up" : ""}`}>{signedMoney(v)}</span>;
}

/**
 * The play wallet: $50 to start, worth whatever its holdings fetch today.
 * Lives in this browser only; reset puts $50 back and clears everything.
 */
export default function Wallet() {
  const { w, quotes, markets, value, cash, held, waiting, loading } = useWalletLive();
  const [confirm, setConfirm] = useState(false);
  const [trade, setTrade] = useState<{ q?: Quote; m?: Market; side?: "yes" | "no" } | null>(null);
  const gain = value - START;
  const byKind = KINDS.map((k) => ({ ...k, list: w.holdings.filter((h) => h.kind === k.kind).sort((a, b) => b.cost - a.cost) }));
  const part = (k: Kind) => w.holdings.filter((h) => h.kind === k).reduce((s, h) => s + (worth(h, quotes, markets) ?? h.cost), 0);
  const split = [...KINDS.map((k) => ({ label: k.label, tone: k.tone, v: part(k.kind) })), { label: waiting > 0.004 ? "Cash and orders" : "Cash", tone: "var(--srf-line-strong)", v: cash + waiting }].filter((x) => x.v > 0.004);
  const won = w.done.filter((d) => d.what === "won").length;
  const called = w.done.filter((d) => d.what === "won" || d.what === "lost").length;

  const open = (h: Holding) => {
    if (h.kind === "pred") { const m = markets.get(h.key); if (m) setTrade({ m, side: h.side }); }
    else { const q = quotes.get(h.key); if (q) setTrade({ q }); }
  };

  return (
    <div className="grid gap-[18px] lg:grid-cols-[1fr_1.2fr] items-start">
      <Panel i={1} title={<>Your play <em className="italic">wallet</em></>} sub={`Started with ${money(START)} on ${new Date(w.began).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}. Kept in this browser only.`}>
        <p className="srf-flabel !mb-1">worth now</p>
        <p className="wallet-big font-mono">{loading ? "…" : money(value)}</p>
        <p className="font-mono text-[14px]"><Change v={gain} /> <span className="text-foreground/60">({gain >= 0 ? "+" : "−"}{Math.abs((gain / START) * 100).toFixed(1)}%) since you started</span></p>
        {split.length > 0 && (
          <>
            <div className="wallet-split" role="img" aria-label={split.map((s) => `${s.label} ${Math.round((s.v / value) * 100)}%`).join(", ")}>
              {split.map((s) => <span key={s.label} style={{ width: `${(s.v / value) * 100}%`, background: s.tone }} />)}
            </div>
            <ul className="wallet-legend font-mono">
              {split.map((s) => <li key={s.label}><span className="wallet-sw" style={{ background: s.tone }} />{s.label} {money(s.v)}</li>)}
            </ul>
          </>
        )}
        <div className="wallet-figs font-mono">
          <p><span>cash</span>{money(cash)}</p>
          <p><span>in holdings</span>{money(held)}</p>
          <p><span>bets called right</span>{called ? `${won} of ${called}` : "—"}</p>
        </div>
        <div className="wallet-reset">
          <p className="text-[15px] text-foreground">Start over</p>
          <p className="srf-hint !mt-1">Clears every share, coin, bet and waiting order, and puts {money(START)} back. This can't be undone.</p>
          {confirm ? (
            <div className="flex gap-2 mt-3">
              <button type="button" className="wallet-danger flex-1" onClick={() => { resetWallet(); setConfirm(false); }}>Yes, reset to {money(START)}</button>
              <button type="button" className="srf-chip flex-1 justify-center" onClick={() => setConfirm(false)}>Keep it</button>
            </div>
          ) : (
            <button type="button" className="wallet-danger w-full mt-3" onClick={() => setConfirm(true)}>Reset to {money(START)}</button>
          )}
        </div>
        <p className="srf-hint">Play money only. No account, nothing sent to a server: only the tickers and market ids you hold are asked about, to price them. Clearing this site's data in your browser resets the wallet too.</p>
      </Panel>

      <div className="grid gap-[18px] min-w-0">
        {w.orders.length > 0 && (
          <Panel i={2} title="Waiting for an exchange to open" sub="Each fills at the opening price; a buy's dollars are set aside until then.">
            <ul className="wallet-rows">
              {w.orders.map((o) => (
                <li key={o.id} className="wallet-row">
                  <span className="min-w-0"><span className="wallet-name">{o.action === "buy" ? "Buy" : "Sell"} · {o.name}</span><span className="wallet-sub font-mono">{o.key} · {o.action === "buy" ? money(o.usd) : `${qtyText(o.qty ?? 0)} shares`} · placed {new Date(o.placed).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></span>
                  <button type="button" className="srf-clear" onClick={() => act((x) => cancel(x, o.id))}>cancel</button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {byKind.map((k, n) => (
          <Panel key={k.kind} i={3 + n} title={k.label} sub={k.list.length ? undefined : k.kind === "pred" ? "No bets yet. Every market has Yes and No to bet on." : k.kind === "crypto" ? "No coins yet." : "No shares yet. Any exchange, fractions allowed."} actions={<a className="srf-clear" href={k.kind === "pred" ? "/global/predictions" : `/global/trade${k.kind === "crypto" ? "?tab=crypto" : ""}`}>{k.list.length ? "trade more →" : "start →"}</a>}>
            {k.list.length > 0 && (
              <ul className="wallet-rows">
                {k.list.map((h) => {
                  const now = worth(h, quotes, markets);
                  const q = quotes.get(h.key);
                  const m = markets.get(h.key);
                  return (
                    <li key={h.id}>
                      <button type="button" className="wallet-row w-full text-left" onClick={() => open(h)}>
                        <span className="min-w-0">
                          <span className="wallet-name">{h.name}{h.exchange && <span className="text-foreground/55 font-mono text-[11px] ml-2 uppercase">{h.exchange}</span>}</span>
                          <span className="wallet-sub font-mono">
                            {h.kind === "pred"
                              ? <>{h.side === "yes" ? "YES" : "NO"} · {qtyText(h.qty)} sh · paid {cents(h.paid)}{m ? ` · now ${chance(m.yes)} yes` : ""}</>
                              : <>{qtyText(h.qty)} {h.kind === "crypto" ? "coins" : "sh"} · paid {local(h.paid, h.currency)}{q ? ` · now ${local(q.price, q.currency)}` : ""}</>}
                            {now != null ? ` · ${money(now)}` : ""}
                          </span>
                        </span>
                        {now != null ? <Change v={now - h.cost} /> : <span className="text-foreground/50 text-[12px]">pricing…</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        ))}
        {w.done.length > 0 && (
          <Panel i={7} title="Settled and sold" sub="Bets pay $1 a share when they resolve your way, nothing when they don't.">
            <ul className="wallet-rows">
              {w.done.slice(0, 30).map((d) => (
                <li key={d.id} className="wallet-row">
                  <span className="min-w-0"><span className="wallet-name">{d.name}</span><span className="wallet-sub font-mono">{d.side ? `${d.side.toUpperCase()} · ` : ""}{d.what === "void" ? "cancelled, stake back" : d.what} · paid {money(d.cost)}, got {money(d.got)} · {new Date(d.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span></span>
                  <Change v={d.got - d.cost} />
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {loading && <Skeleton rows={2} />}
      </div>
      <Sheet open={!!trade} onClose={() => setTrade(null)} label="paper trade">
        {trade?.q && <AssetTicket q={trade.q} onClose={() => setTrade(null)} />}
        {trade?.m && <BetTicket m={trade.m} side={trade.side} onClose={() => setTrade(null)} />}
      </Sheet>
    </div>
  );
}
