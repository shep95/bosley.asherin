import { useEffect, useState } from "react";
import { useFeed } from "./api";
import { MARKETS } from "./catalog";
import { flag } from "./format";
import { INDEXES } from "./markets";

const H = 3_600_000;

/** The regular sessions of one exchange around now, as [start, end] instants (weekdays, exchange-local hours). */
function sessions(tz: string, open: readonly [number, number], now: number): [number, number][] {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const local = Number(get("hour")) + Number(get("minute")) / 60;
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  const midnight = now - local * H;
  return [-1, 0, 1, 2]
    .filter((d) => {
      const day = (((dow + d) % 7) + 7) % 7;
      return day !== 0 && day !== 6;
    })
    .map((d) => [midnight + d * 24 * H + open[0] * H, midnight + d * 24 * H + open[1] * H] as [number, number]);
}

const span = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
};

function OpenedAt({ iso }: { iso: string }) {
  const feed = useFeed<{ opened: { t: string; gap: number } | null; change: number | null }>("chart", { country: iso, kind: "index" }, Boolean(INDEXES[iso]));
  const o = feed.data?.data.opened;
  if (!o) return <span className="sun-gap">—</span>;
  return (
    <span className={`sun-gap ${o.gap < 0 ? "down" : "up"}`} title={`opening gap on ${o.t}: the open against the previous close`}>
      {o.gap > 0 ? "+" : o.gap < 0 ? "−" : ""}
      {Math.abs(o.gap * 100).toFixed(2)}% at the open
    </span>
  );
}

/**
 * Follow the sun: every major exchange's session laid on one 24-hour band
 * centred on this moment in the reader's own time. What is open, what opens
 * next and in how long, and how far each market gapped at its latest open.
 */
export function SunBand({ onPick }: { onPick: (iso: string) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const from = now - 12 * H;
  const pct = (t: number) => Math.max(0, Math.min(100, ((t - from) / (24 * H)) * 100));
  const hours = Array.from({ length: 9 }, (_, k) => from + k * 3 * H);

  return (
    <div className="sun" role="group" aria-label="exchange sessions over the next and last twelve hours">
      <div className="sun-axis-row" aria-hidden="true">
      <div className="sun-axis">
        {hours.map((t) => (
          <span key={t} style={{ left: `${pct(t)}%` }}>
            {new Date(Math.round(t / H) * H).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        ))}
      </div>
      </div>
      <ul className="sun-rows">
        {MARKETS.map((m) => {
          const ss = sessions(m.tz, m.open, now);
          const live = ss.find(([a, b]) => now >= a && now < b);
          const next = ss.find(([a]) => a > now);
          const status = live ? `open · closes in ${span(live[1] - now)}` : next ? `opens in ${span(next[0] - now)}` : "closed";
          return (
            <li key={m.ex}>
              <button type="button" className="sun-row" onClick={() => onPick(m.iso)} disabled={!INDEXES[m.iso]} title={INDEXES[m.iso] ? `open ${INDEXES[m.iso]!.name}` : undefined}>
                <span className="sun-name">
                  <span aria-hidden="true">{flag(m.iso)}</span> {m.city} <span className="sun-ex">{m.ex}</span>
                </span>
                <span className="sun-track" aria-hidden="true">
                  {ss
                    .filter(([a, b]) => b > from && a < from + 24 * H)
                    .map(([a, b]) => (
                      <span key={a} className={`sun-session${now >= a && now < b ? " live" : ""}`} style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%` }} />
                    ))}
                  <span className="sun-now" />
                </span>
                <span className={`sun-status${live ? " live" : ""}`}>{status}</span>
                <OpenedAt iso={m.iso} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="srf-hint mt-2">Times are yours. Sessions are each exchange's regular weekday hours; public holidays are not marked. The centre line is now.</p>
    </div>
  );
}
