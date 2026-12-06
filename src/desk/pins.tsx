import { useEffect, useSyncExternalStore } from "react";
import { Bell, BellOff, Star } from "lucide-react";
import { alertsSupported, announceOnce, useAlerts } from "./alerts";
import { useFeed } from "./api";
import { countryByIso } from "./catalog";
import { flag } from "./format";
import { Panel } from "./kit";
import { INDEXES } from "./markets";

/**
 * My desk: the countries a reader keeps an eye on, held in this browser
 * only (no account, nothing sent anywhere). A link carries the list to
 * another device: /global?pins=JP,NG adds those countries on arrival.
 */
const KEY = "bosley:pins";
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    cache = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && countryByIso.has(x)).slice(0, 24) : [];
  } catch {
    cache = [];
  }
  return cache;
}
function write(next: string[]) {
  cache = [...new Set(next)].filter((x) => countryByIso.has(x)).slice(0, 24);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* private mode: the pins last for this visit */
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const EMPTY: string[] = [];

export function usePins() {
  const pins = useSyncExternalStore(subscribe, read, () => EMPTY);
  return { pins, toggle: (iso: string) => write(pins.includes(iso) ? pins.filter((x) => x !== iso) : [...pins, iso]), remove: (iso: string) => write(pins.filter((x) => x !== iso)) };
}

/** Pins carried in a link are added once, then the link is tidied. */
export function importPinsFromLink() {
  const p = new URLSearchParams(location.search);
  const got = (p.get("pins") ?? "").toUpperCase().split(",").filter((x) => countryByIso.has(x));
  if (!got.length) return;
  write([...read(), ...got]);
  p.delete("pins");
  history.replaceState(null, "", `${location.pathname}${p.size ? `?${p}` : ""}`);
}

/**
 * Pinning has a little weight: a small copy of the flag arcs from the button
 * to where My desk lives (the desk link in the header), which bounces once.
 */
function flyFlag(iso: string, from: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = document.querySelector<HTMLElement>('.site-header a[href="/global"]') ?? document.querySelector<HTMLElement>(".desk-title");
  if (!target) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const el = document.createElement("span");
  el.className = "fly-flag";
  el.textContent = flag(iso);
  el.style.left = `${a.left + a.width / 2 - 12}px`;
  el.style.top = `${a.top + a.height / 2 - 12}px`;
  document.body.append(el);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  el.animate(
    [
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 80}px) scale(1.2)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.5)`, opacity: 0.2 },
    ],
    { duration: 600, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  ).onfinish = () => {
    el.remove();
    target.animate([{ transform: "none" }, { transform: "translateY(-4px)" }, { transform: "none" }], { duration: 300, easing: "ease-out" });
  };
}

export function PinButton({ iso }: { iso: string }) {
  const { pins, toggle } = usePins();
  const on = pins.includes(iso);
  return (
    <button type="button" className="pin-btn" aria-pressed={on} onClick={(e) => { if (!on) flyFlag(iso, e.currentTarget); toggle(iso); }} title={on ? "on my desk: tap to remove" : "keep on my desk"}>
      <Star /> {on ? "on my desk" : "add to my desk"}
    </button>
  );
}

function IndexMove({ iso }: { iso: string }) {
  const feed = useFeed<{ name: string; change: number | null; moves?: { t: string; pct: number; when: string }[] }>("chart", { country: iso, kind: "index" }, Boolean(INDEXES[iso]));
  const d = feed.data?.data;
  // a marked move in the last two days is announced once, if the reader asked for alerts
  useEffect(() => {
    const last = d?.moves?.at(-1);
    if (!d || !last || Date.now() - Date.parse(`${last.t}T00:00:00Z`) > 3 * 86_400_000) return;
    const name = countryByIso.get(iso)?.name ?? iso;
    announceOnce(`move:${iso}:${last.t}`, `${name}: ${d.name} ${last.pct < 0 ? "fell" : "rose"} ${Math.abs(last.pct * 100).toFixed(2)}%`, `An unusual move ${last.when}, on ${last.t}. Open its chart for what the press was reporting.`, `/global/charts?country=${iso}`);
  }, [d, iso]);
  if (!INDEXES[iso]) return <span className="text-foreground/50">no public index</span>;
  if (!d || d.change == null) return <span className="text-foreground/50">{INDEXES[iso]!.name} …</span>;
  return (
    <span>
      {d.name} <span className={`move-pct ${d.change < 0 ? "down" : "up"}`}>{d.change > 0 ? "+" : d.change < 0 ? "−" : ""}{Math.abs(d.change * 100).toFixed(2)}%</span>
    </span>
  );
}

/* ---- watching: coins and founders, beside the pinned countries (this browser only) ---- */

type WatchKind = "coin" | "founder";
const WKEY = "bosley:watch";
const wl = new Set<() => void>();
let wcache: Record<WatchKind, string[]> | null = null;
const WEMPTY: Record<WatchKind, string[]> = { coin: [], founder: [] };
function wread(): Record<WatchKind, string[]> {
  if (wcache) return wcache;
  try {
    const raw = JSON.parse(localStorage.getItem(WKEY) ?? "{}") as Partial<Record<WatchKind, unknown>>;
    const clean = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^[\w.-]{1,40}$/.test(x)).slice(0, 24) : []);
    wcache = { coin: clean(raw.coin), founder: clean(raw.founder) };
  } catch {
    wcache = { coin: [], founder: [] };
  }
  return wcache;
}
function wwrite(next: Record<WatchKind, string[]>) {
  wcache = next;
  try {
    localStorage.setItem(WKEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  wl.forEach((l) => l());
}
export function useWatch(kind: WatchKind) {
  const all = useSyncExternalStore((l) => (wl.add(l), () => wl.delete(l)), wread, () => WEMPTY);
  const list = all[kind];
  return { list, toggle: (id: string) => wwrite({ ...all, [kind]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] }) };
}

/** A star to watch a coin or a founder from My desk. */
export function WatchButton({ kind, id, label }: { kind: WatchKind; id: string; label: string }) {
  const { list, toggle } = useWatch(kind);
  const on = list.includes(id);
  return (
    <button type="button" className="watch-btn" aria-pressed={on} onClick={(e) => { e.stopPropagation(); toggle(id); }} title={on ? `watching ${label}: tap to stop` : `watch ${label} on my desk`} aria-label={on ? `stop watching ${label}` : `watch ${label}`}>
      <Star />
    </button>
  );
}

interface Coin { id: string; symbol: string; name: string; price: number; h24: number | null }
interface Person { id: string; name: string; company: string; worth: number }
interface Vote { date: string | null; iso2: string | null; country: string; what: string; url: string }

function Watched() {
  const coins = useWatch("coin");
  const people = useWatch("founder");
  const { pins } = usePins();
  const crypto = useFeed<{ coins: Coin[] }>("crypto", {}, coins.list.length > 0);
  const founders = useFeed<{ people: Person[] }>("founders", {}, people.list.length > 0);
  const votes = useFeed<{ elections: Vote[] }>("elections", {}, pins.length > 0);
  const today = new Date().toISOString().slice(0, 10);
  const next = (votes.data?.data.elections ?? []).filter((e) => e.iso2 && pins.includes(e.iso2) && e.date && e.date >= today).slice(0, 4);
  const cs = (crypto.data?.data.coins ?? []).filter((c) => coins.list.includes(c.id));
  const ps = (founders.data?.data.people ?? []).filter((p) => people.list.includes(p.id));
  if (!cs.length && !ps.length && !next.length) return null;
  return (
    <div className="watched">
      {next.length > 0 && (
        <p><span className="srf-flabel !mb-0 mr-2">votes ahead</span>{next.map((e) => <a key={e.url + e.date} className="watch-chip" href={e.url} target="_blank" rel="noopener noreferrer nofollow">{flag(e.iso2!)} {e.country} · {e.what} · {e.date}</a>)}</p>
      )}
      {cs.length > 0 && (
        <p><span className="srf-flabel !mb-0 mr-2">coins</span>{cs.map((c) => <a key={c.id} className="watch-chip" href="/global/crypto">{c.symbol} ${c.price < 1 ? c.price.toPrecision(3) : c.price.toLocaleString("en-US", { maximumFractionDigits: 2 })} <span className={`move-pct ${(c.h24 ?? 0) < 0 ? "down" : "up"}`}>{c.h24 != null ? `${c.h24 > 0 ? "+" : ""}${c.h24.toFixed(2)}%` : ""}</span></a>)}</p>
      )}
      {ps.length > 0 && (
        <p><span className="srf-flabel !mb-0 mr-2">founders</span>{ps.map((p) => <a key={p.id} className="watch-chip" href="/global/founders">{p.name} · ${(p.worth / 1e9).toFixed(1)}B</a>)}</p>
      )}
    </div>
  );
}

/** The reader's own front page: each pinned country, its market today, and the ways in. */
export function MyDesk() {
  const { pins, remove } = usePins();
  const coins = useWatch("coin");
  const people = useWatch("founder");
  const alerts = useAlerts();
  if (!pins.length && !coins.list.length && !people.list.length) return null;
  const link = `${location.origin}/global?pins=${pins.join(",")}`;
  return (
    <Panel
      i={0}
      title="My desk"
      sub="The countries, coins and founders you keep an eye on. Kept in this browser only."
      actions={
        <span className="flex flex-wrap items-center gap-3">
          {alertsSupported() && (
            <button type="button" className="pin-btn" aria-pressed={alerts.on} disabled={alerts.blocked} onClick={() => void alerts.toggle()} title={alerts.blocked ? "notifications are blocked for this site in your browser's settings" : "a notification from this browser when one of these markets makes an unusual move, while Bosley is open"}>
              {alerts.on ? <Bell /> : <BellOff />} {alerts.on ? "alerts on" : alerts.blocked ? "alerts blocked" : "alert me to big moves"}
            </button>
          )}
          <button type="button" className="srf-clear !text-[12.5px]" onClick={() => void navigator.clipboard?.writeText(link)} title="copies a link that adds these countries on another device">
            copy as a link
          </button>
        </span>
      }
    >
      <Watched />
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {pins.map((iso) => {
          const c = countryByIso.get(iso)!;
          return (
            <li key={iso} className="pin-card">
              <p className="flex items-center gap-2 text-[15px] text-foreground">
                <span className="text-[20px] leading-none">{flag(iso)}</span> {c.name}
                <button type="button" className="ml-auto text-[11.5px] text-foreground/55 hover:text-foreground" onClick={() => remove(iso)} aria-label={`remove ${c.name} from my desk`}>
                  remove
                </button>
              </p>
              <p className="mt-1 text-[12.5px] text-foreground/75"><IndexMove iso={iso} /></p>
              <p className="mt-2 flex gap-4 text-[12.5px]">
                <a className="side-more !ml-0" href={`/global/country?c=${iso}`}>its file →</a>
                <a className="side-more !ml-0" href={`/global/news?country=${iso}`}>its news →</a>
                <a className="side-more !ml-0" href={`/global/charts?country=${iso}`}>its charts →</a>
              </p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
