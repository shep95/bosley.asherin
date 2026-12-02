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

export function PinButton({ iso }: { iso: string }) {
  const { pins, toggle } = usePins();
  const on = pins.includes(iso);
  return (
    <button type="button" className="pin-btn" aria-pressed={on} onClick={() => toggle(iso)} title={on ? "on my desk: tap to remove" : "keep on my desk"}>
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

/** The reader's own front page: each pinned country, its market today, and the ways in. */
export function MyDesk() {
  const { pins, remove } = usePins();
  const alerts = useAlerts();
  if (!pins.length) return null;
  const link = `${location.origin}/global?pins=${pins.join(",")}`;
  return (
    <Panel
      i={0}
      title="My desk"
      sub="The countries you keep an eye on. Kept in this browser only."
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
