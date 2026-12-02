import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Live market ticks, straight from the exchange.
 *
 * One WebSocket to Coinbase Exchange's public feed (no key), the `ticker`
 * channel: every trade on a subscribed book arrives as it happens. Ticks are
 * folded into a store and published to React at most once per second, so the
 * page updates every second while anything trades, without re-rendering on
 * every one of hundreds of messages. A rolling per-second series is kept for
 * each product so charts can flow. The socket reconnects with backoff and
 * pauses while the tab is hidden.
 */
export interface Tick {
  price: number;
  open24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  bid: number | null;
  ask: number | null;
  side: "buy" | "sell" | null;
  time: number;
  /** direction of the last change: 1 up, -1 down, 0 none */
  dir: 1 | -1 | 0;
  /** one point per second, newest last, up to SERIES_MAX */
  series: [number, number][];
}

const SERIES_MAX = 600; // ten minutes
const URL = "wss://ws-feed.exchange.coinbase.com";

const ticks = new Map<string, Tick>();
const wanted = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
let ws: WebSocket | null = null;
let status: "idle" | "connecting" | "live" | "down" = "idle";
let backoff = 1000;
let dirty = false;

const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

// publish once a second; also lays down a series point for every product each
// second (carrying the last price forward), so a quiet book still flows.
let pump: number | null = null;
function startPump() {
  if (pump != null) return;
  pump = window.setInterval(() => {
    const now = Math.floor(Date.now() / 1000) * 1000;
    ticks.forEach((t) => {
      const last = t.series[t.series.length - 1];
      if (!last || last[0] !== now) t.series.push([now, t.price]);
      else last[1] = t.price;
      if (t.series.length > SERIES_MAX) t.series.splice(0, t.series.length - SERIES_MAX);
    });
    if (dirty || ticks.size) {
      dirty = false;
      emit();
    }
  }, 1000);
}

function connect() {
  if (typeof window === "undefined" || !wanted.size || document.hidden) return;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  status = "connecting";
  try {
    ws = new WebSocket(URL);
  } catch {
    status = "down";
    return;
  }
  ws.onopen = () => {
    status = "live";
    backoff = 1000;
    ws!.send(JSON.stringify({ type: "subscribe", product_ids: [...wanted], channels: ["ticker"] }));
    emit();
  };
  ws.onmessage = (ev) => {
    let m: Record<string, string>;
    try {
      m = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    if (m.type !== "ticker" || !m.product_id) return;
    const price = Number(m.price);
    if (!Number.isFinite(price)) return;
    const prev = ticks.get(m.product_id);
    const dir: Tick["dir"] = prev ? (price > prev.price ? 1 : price < prev.price ? -1 : prev.dir) : 0;
    ticks.set(m.product_id, {
      price,
      open24h: Number(m.open_24h),
      high24h: Number(m.high_24h),
      low24h: Number(m.low_24h),
      volume24h: Number(m.volume_24h),
      bid: m.best_bid ? Number(m.best_bid) : null,
      ask: m.best_ask ? Number(m.best_ask) : null,
      side: (m.side as Tick["side"]) ?? null,
      time: m.time ? Date.parse(m.time) : Date.now(),
      dir,
      series: prev?.series ?? [],
    });
    dirty = true;
  };
  ws.onclose = () => {
    ws = null;
    status = "down";
    emit();
    if (!document.hidden && wanted.size) {
      window.setTimeout(connect, backoff);
      backoff = Math.min(backoff * 2, 30_000);
    }
  };
  ws.onerror = () => ws?.close();
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) ws?.close();
    else connect();
  });
}

function want(ids: string[]) {
  let added = false;
  for (const id of ids) if (!wanted.has(id)) (wanted.add(id), (added = true));
  startPump();
  if (ws?.readyState === WebSocket.OPEN && added) {
    ws.send(JSON.stringify({ type: "subscribe", product_ids: ids, channels: ["ticker"] }));
  } else connect();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Live ticks for these Coinbase products (e.g. "BTC-USD"); re-renders at most once a second. */
export function useLiveTicks(ids: string[]) {
  const key = ids.join(",");
  useEffect(() => {
    if (ids.length) want(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useSyncExternalStore(subscribe, () => version, () => 0);
  return { ticks, status };
}

/** A clock that ticks every second (for "updated 4s ago" and live dates). */
export function useSecond() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}
