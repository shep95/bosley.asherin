import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import { useFeed, type CryptoData } from "./api";
import { countryByIso } from "./catalog";
import { flag } from "./format";
import { useWalletLive } from "./holdings";
import { usePins } from "./pins";
import { readVisit, sinceText, type PulseData } from "./Pulse";
import { money, signedMoney } from "./trade";

const nameOf = (iso: string) => countryByIso.get(iso)?.name ?? iso;
const list = (xs: string[]) => xs.join(", ").replace(/, ([^,]*)$/, " and $1");

/** "Good morning", by the reader's own clock, and the date (the masthead above says the rest). */
export function Greeting() {
  const now = new Date();
  const h = now.getHours();
  const part = h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  return (
    <p className="today-hello">{part}. <span>{now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</span></p>
  );
}

/** One quiet line of the day's markets: the benchmarks the briefing reads, and the two largest coins. */
export function TodayStrip() {
  const pulse = useFeed<PulseData>("pulse");
  const crypto = useFeed<CryptoData>("crypto");
  const marks = pulse.data?.data.markets ?? [];
  const coins = (crypto.data?.data.coins ?? []).filter((c) => c.symbol === "BTC" || c.symbol === "ETH");
  if (!marks.length && !coins.length) return null;
  return (
    <ul className="today-strip srf-xscroll" aria-label="markets today">
      {marks.map((m) => (
        <li key={m.name}><a href="/global/charts">{m.name} <span className={`move-pct ${m.change < 0 ? "down" : "up"}`}>{m.change < 0 ? "▼" : "▲"}{Math.abs(m.change * 100).toFixed(2)}%</span></a></li>
      ))}
      {coins.map((c) => (
        <li key={c.id}><a href="/global/trade?tab=crypto">{c.symbol} {money(c.price).replace(/\.\d\d$/, "")} {c.h24 != null && <span className={`move-pct ${c.h24 < 0 ? "down" : "up"}`}>{c.h24 < 0 ? "▼" : "▲"}{Math.abs(c.h24).toFixed(2)}%</span>}</a></li>
      ))}
    </ul>
  );
}

const SEEN = "bosley:wallet-seen";

/**
 * Since you were here: what is new against what this device saw last time
 * (kept in this browser only). Says nothing on a first visit, or a return
 * within twenty minutes.
 */
export function Since() {
  const pulse = useFeed<PulseData>("pulse");
  const d = pulse.data?.data;
  const { pins } = usePins();
  const { value, w } = useWalletLive();
  const [last] = useState(readVisit);
  const [seen] = useState(() => {
    try { return JSON.parse(localStorage.getItem(SEEN) ?? "null") as { at: number; value: number } | null; } catch { return null; }
  });
  // the wallet's worth is noted on leaving, for next time
  useEffect(() => {
    const save = () => { try { localStorage.setItem(SEEN, JSON.stringify({ at: Date.now(), value })); } catch { /* private mode */ } };
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [value]);

  if (!d || !last || Date.now() - last.at < 20 * 60_000) return null;
  const items: { k: string; node: React.ReactNode; href: string }[] = [];
  const pinned = d.countries.filter((c) => pins.includes(c.iso2));
  if (pinned.length) items.push({ k: "pins", href: `/global/news?country=${pinned[0]!.iso2}`, node: <><b>{list(pinned.slice(0, 3).map((c) => `${flag(c.iso2)} ${nameOf(c.iso2)}`))}</b> {pinned.length > 1 ? "are" : "is"} in the news: {list(pinned.slice(0, 3).map((c) => `${c.count} headlines`))}</> });
  const fresh = d.countries.slice(0, 5).filter((c) => !last.top.includes(c.iso2) && !pins.includes(c.iso2));
  if (fresh.length) items.push({ k: "fresh", href: `/global/country?c=${fresh[0]!.iso2}`, node: <>Newly at the top of the news: <b>{list(fresh.map((c) => nameOf(c.iso2)))}</b></> });
  const moves = d.markets
    .filter((m) => last.markets[m.name])
    .map((m) => ({ name: m.name, ch: m.last / last.markets[m.name]! - 1 }))
    .filter((m) => Math.abs(m.ch) >= 0.005)
    .sort((a, b) => Math.abs(b.ch) - Math.abs(a.ch))
    .slice(0, 2);
  for (const m of moves) items.push({ k: m.name, href: "/global/charts", node: <>{m.name} <span className={`move-pct ${m.ch < 0 ? "down" : "up"}`}>{m.ch < 0 ? "fell" : "rose"} {Math.abs(m.ch * 100).toFixed(1)}%</span></> });
  if (seen && (w.holdings.length || w.orders.length) && Math.abs(value - seen.value) >= 0.01) items.push({ k: "wallet", href: "/global/wallet", node: <>Your play wallet is worth <b>{money(value)}</b>, <span className={`move-pct ${value < seen.value ? "down" : "up"}`}>{signedMoney(value - seen.value)}</span></> });
  const at = new Date(last.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  return (
    <section className="since" aria-label="since you were last here">
      <p className="since-k">Since you were here · {Date.now() - last.at < 86_400_000 ? at : `${sinceText(Date.now() - last.at)} ago`}</p>
      {items.length ? (
        <ul>{items.map((x) => <li key={x.k}><a href={x.href}><span className="since-dot" aria-hidden="true" /><span>{x.node}</span></a></li>)}</ul>
      ) : (
        <p className="text-[15px] text-foreground/80">Little has changed at the top. The world kept to its course.</p>
      )}
    </section>
  );
}

/** The end of the page says so: a feed with an end is one you can put down. */
export function CaughtUp() {
  return (
    <section className="caught-up" aria-label="end of today">
      <CircleCheck aria-hidden="true" />
      <p className="caught-up-k">You're caught up.</p>
      <p className="srf-hint !mt-1">The desk keeps itself current while it's open. Everything else is one search away: press / or tap search.</p>
    </section>
  );
}
