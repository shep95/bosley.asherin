import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { ago } from "./format";
import { chance, cents, traded, VENUE_NAME, type Market } from "./predict";
import { act, betPrice, buy, holdingId, local, money, qtyText, queue, reserved, sell, signedMoney, useWallet, type Quote } from "./trade";

/** A sheet from the bottom on a phone, a dialog on a wide screen. Escape or a tap outside closes it. */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {open && (
        <div className="sheet-body">
          <button type="button" className="sheet-x" onClick={onClose} aria-label="close"><X /></button>
          {children}
        </div>
      )}
    </dialog>
  );
}

const AMOUNTS = [1, 5, 10];

function Amount({ value, onChange, max, label = "Amount in dollars", all = "All cash" }: { value: string; onChange: (v: string) => void; max: number; label?: string; all?: string }) {
  return (
    <div>
      <label className="srf-flabel block" htmlFor="ticket-amt">{label}</label>
      <input id="ticket-amt" className="ticket-amt" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, "").slice(0, 9))} />
      <div className="ticket-quick">
        {AMOUNTS.map((a) => <button key={a} type="button" className="srf-chip" aria-pressed={Number(value) === a} onClick={() => onChange(String(a))}>${a}</button>)}
        <button type="button" className="srf-chip" aria-pressed={Number(value) === Math.floor(max * 100) / 100 && max > 0} onClick={() => onChange((Math.floor(max * 100) / 100).toFixed(2))}>{all}</button>
      </div>
    </div>
  );
}

const Line = ({ k, v, tone }: { k: string; v: ReactNode; tone?: "up" | "down" }) => (
  <p className="ticket-line"><span>{k}</span><span className={tone ? `move-pct ${tone}` : "font-mono"}>{v}</span></p>
);

/** Buy or sell Yes or No on one prediction market, with play money. */
export function BetTicket({ m, side: first = "yes", onClose }: { m: Market; side?: "yes" | "no"; onClose: () => void }) {
  const w = useWallet();
  const [side, setSide] = useState<"yes" | "no">(first);
  const [amt, setAmt] = useState("5");
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const price = betPrice(m, side, "buy");
  const usd = Number(amt) || 0;
  const shares = price > 0 ? usd / price : 0;
  const held = w.holdings.find((h) => h.id === holdingId("pred", m.id, side));
  const sellAt = betPrice(m, side, "sell");
  const place = () => {
    const e = act((x) => buy(x, { kind: "pred", key: m.id, name: m.q, currency: "USD", price, usdPerUnit: 1, side, venue: m.venue, url: m.url }, usd));
    setErr(e);
    if (!e) setDone(`Bought ${qtyText(shares)} ${side === "yes" ? "Yes" : "No"} shares for ${money(usd)}.`);
  };
  const sellAll = () => {
    if (!held) return;
    const e = act((x) => sell(x, held.id, held.qty, sellAt, 1));
    setErr(e);
    if (!e) setDone(`Sold for ${money(held.qty * sellAt)}.`);
  };
  return (
    <>
      <p className="srf-flabel">{m.cat} · {VENUE_NAME[m.venue]}{m.play ? " · play-money venue" : ""}</p>
      <h2 className="ticket-q">{m.q}</h2>
      <p className="ticket-big"><span className="font-mono">{chance(m.yes)}</span> <span className="text-foreground/60 text-[14px]">chance of Yes, by the money</span></p>
      <p className="srf-hint !mt-1">{traded(m)}{m.ends ? ` · closes ${new Date(m.ends).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}` : ""} · <a className="underline" href={m.url} target="_blank" rel="noopener noreferrer nofollow">the market itself ↗</a></p>
      <div className="ticket-box">
        <div className="ticket-sides" role="group" aria-label="side">
          <button type="button" className="bet-yes" aria-pressed={side === "yes"} onClick={() => setSide("yes")}>Yes · {cents(betPrice(m, "yes", "buy"))}</button>
          <button type="button" className="bet-no" aria-pressed={side === "no"} onClick={() => setSide("no")}>No · {cents(betPrice(m, "no", "buy"))}</button>
        </div>
        <Amount value={amt} onChange={(v) => (setAmt(v), setErr(null), setDone(null))} max={w.cash} />
        <div className="ticket-sum">
          <Line k="Price per share" v={cents(price)} />
          <Line k="Shares" v={qtyText(shares)} />
          <Line k={`If ${side === "yes" ? "Yes" : "No"}, you get`} v={`${money(shares)} (${signedMoney(shares - usd)})`} tone="up" />
          <Line k={`If ${side === "yes" ? "No" : "Yes"}, you lose`} v={money(usd)} tone="down" />
        </div>
        <button type="button" className="ticket-go" disabled={!(usd > 0) || price >= 1} onClick={place}>Buy {side === "yes" ? "Yes" : "No"} · {money(usd)}</button>
        {held && (
          <button type="button" className="srf-chip w-full justify-center" onClick={sellAll}>
            Sell your {qtyText(held.qty)} {side === "yes" ? "Yes" : "No"} shares at {cents(sellAt)} · {money(held.qty * sellAt)}
          </button>
        )}
        {err && <p className="ticket-err" role="alert">{err}</p>}
        {done && <p className="ticket-ok" role="status">{done} <a className="underline" href="/global/wallet">See your wallet →</a></p>}
        <p className="srf-hint text-center !mt-0">Cash {money(w.cash)}. Play money, kept on this device only. Odds are what people are betting, not what will happen.</p>
      </div>
      <button type="button" className="sr-only" onClick={onClose}>close</button>
    </>
  );
}

const hhmm = (t: number, tz: string) => new Intl.DateTimeFormat(undefined, { timeZone: tz, hour: "2-digit", minute: "2-digit", weekday: "short" }).format(t);

/** Buy or sell a share or a coin, by dollars, in fractions; a closed exchange queues the order for its opening. */
export function AssetTicket({ q, onClose }: { q: Quote; onClose: () => void }) {
  const w = useWallet();
  const [mode, setMode] = useState<"buy" | "sell">("buy");
  const [amt, setAmt] = useState("10");
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const kind = q.kind;
  const usdPrice = q.price * q.usdPerUnit;
  const usd = Number(amt) || 0;
  const qty = usdPrice > 0 ? usd / usdPrice : 0;
  const held = w.holdings.find((h) => h.id === holdingId(kind, q.symbol));
  const free = held ? held.qty - reserved(w, held) : 0;
  const ch = q.prev ? q.price / q.prev - 1 : null;
  const go = () => {
    setErr(null);
    setDone(null);
    let e: string | null;
    if (mode === "buy") {
      e = q.open
        ? act((x) => buy(x, { kind, key: q.symbol, name: q.name, currency: q.currency, price: q.price, usdPerUnit: q.usdPerUnit, exchange: q.exchange }, usd))
        : act((x) => queue(x, { action: "buy", kind, key: q.symbol, name: q.name, currency: q.currency, exchange: q.exchange, usd }));
      if (!e) setDone(q.open ? `Bought ${qtyText(qty)} of ${q.name} for ${money(usd)}.` : `Order placed: ${money(usd)} of ${q.name}, to fill at the next opening price.`);
    } else {
      // within a cent of everything held means everything: no crumbs left behind
      const n = usd >= free * usdPrice - 0.01 ? free : Math.min(free, qty);
      e = q.open
        ? held ? act((x) => sell(x, held.id, n, q.price, q.usdPerUnit)) : "You don't hold this."
        : act((x) => queue(x, { action: "sell", kind, key: q.symbol, name: q.name, currency: q.currency, exchange: q.exchange, qty: n }));
      if (!e) setDone(q.open ? `Sold ${qtyText(n)} for ${money(n * usdPrice)}.` : `Sell order placed: ${qtyText(n)}, to fill at the next opening price.`);
    }
    setErr(e);
  };
  return (
    <>
      <p className="srf-flabel">{q.symbol} · {q.exchange}</p>
      <h2 className="ticket-q">{q.name}</h2>
      <p className="ticket-big">
        <span className="font-mono">{local(q.price, q.currency)}</span>{" "}
        {ch != null && <span className={`move-pct ${ch < 0 ? "down" : "up"}`}>{ch < 0 ? "▼" : "▲"}{Math.abs(ch * 100).toFixed(2)}%</span>}
      </p>
      {q.currency !== "USD" && <p className="srf-hint !mt-1 font-mono">≈ {money(usdPrice)} at {local(1 / q.usdPerUnit, q.currency)} per dollar</p>}
      <p className="ticket-status">
        <span className={`exdot ${q.open ? "is-open" : ""}`} aria-hidden="true" />
        {kind === "crypto" ? "Trades around the clock" : q.open ? `Open · closes ${q.closesAt ? hhmm(q.closesAt, q.tz) : "today"} local` : `Closed${q.opensAt ? ` · opens ${hhmm(q.opensAt, q.tz)} local` : ""} · orders fill at the opening price`}
      </p>
      <p className="srf-hint !mt-1">Price set {ago(q.at)}, as the exchange allows (often 15–20 minutes behind).</p>
      <div className="ticket-box">
        <div className="srf-seg w-full" role="group" aria-label="buy or sell">
          <button type="button" className="flex-1" aria-pressed={mode === "buy"} onClick={() => setMode("buy")}>Buy</button>
          <button type="button" className="flex-1" aria-pressed={mode === "sell"} onClick={() => setMode("sell")} disabled={!held}>Sell</button>
        </div>
        <Amount value={amt} onChange={(v) => (setAmt(v), setErr(null), setDone(null))} max={mode === "buy" ? w.cash : free * usdPrice} all={mode === "buy" ? "All cash" : "All of it"} />
        <div className="ticket-sum">
          {q.currency !== "USD" && <Line k={`In ${q.currency}`} v={local(usd / q.usdPerUnit, q.currency)} />}
          <Line k={kind === "crypto" ? "Coins" : "Shares (fractions allowed)"} v={qtyText(qty)} />
          <Line k="Fills" v={q.open ? `now, at ${local(q.price, q.currency)}` : "at the next opening price"} />
          {held && <Line k="You hold" v={`${qtyText(held.qty)} · ${money(held.qty * usdPrice)}`} />}
          <Line k="Cash after" v={`${money(w.cash)} → ${money(mode === "buy" ? w.cash - usd : w.cash + Math.min(free, qty) * usdPrice)}`} />
        </div>
        <button type="button" className="ticket-go" disabled={!(usd > 0)} onClick={go}>{mode === "buy" ? `Buy ${money(usd)} of ${q.name.split(" ")[0]}` : `Sell ${money(Math.min(free, qty) * usdPrice)}`}</button>
        {err && <p className="ticket-err" role="alert">{err}</p>}
        {done && <p className="ticket-ok" role="status">{done} <a className="underline" href="/global/wallet">See your wallet →</a></p>}
        <p className="srf-hint text-center !mt-0">Play money, kept on this device only. No account, nothing sent anywhere.</p>
      </div>
      <button type="button" className="sr-only" onClick={onClose}>close</button>
    </>
  );
}
