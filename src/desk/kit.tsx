import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, RefreshCw, Search } from "lucide-react";
import { staleAt, useFeed, type NewsItem } from "./api";
import { OWNER_LABEL, ownerOf } from "./ownership";
import { sidesFor, type Side } from "./sides";
import { flag } from "./format";
import { ago, since } from "./format";
import { useSecond } from "./live";
import { readHere } from "./Reader";
import { nodeText, TableExport } from "./report";

/*
 * The Global Desk kit. Every piece speaks the srf vocabulary (src/styles/srf.css)
 * so the desk and the reference SerfDashboard read as one system: glass cards,
 * gold for the series that matters, white at low opacity for context.
 */

/* ------------------------------------------------------------ hooks */

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, Math.round(width)] as const;
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Tween a number toward its target (count-up on arrival, glide on change). */
export function useTween(target: number, ms = 700) {
  const [v, setV] = useState(reducedMotion() ? target : 0);
  const from = useRef(v);
  useEffect(() => {
    if (!Number.isFinite(target)) return;
    if (reducedMotion()) return setV(target);
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = 1 - (1 - t) ** 3;
      const next = start + (target - start) * e;
      from.current = next;
      setV(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** Pointer-following light on .pane / .srf-card surfaces. */
export function usePointerGlow<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: hover)").matches) return;
    const move = (e: globalThis.PointerEvent) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    el.addEventListener("pointermove", move);
    return () => el.removeEventListener("pointermove", move);
  }, []);
  return ref;
}

/* ------------------------------------------------------------ paths */

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Monotone cubic path (no overshoot), straight segments past 160 points. */
export function linePath(xs: number[], ys: number[]): string {
  const n = xs.length;
  if (!n) return "";
  let p = `M${r1(xs[0])},${r1(ys[0])}`;
  if (n === 1) return p;
  if (n > 160) {
    for (let i = 1; i < n; i++) p += `L${r1(xs[i])},${r1(ys[i])}`;
    return p;
  }
  const d: number[] = [];
  const m: number[] = new Array(n);
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    const h = (xs[i + 1] - xs[i]) / 3;
    p += `C${r1(xs[i] + h)},${r1(ys[i] + m[i] * h)} ${r1(xs[i + 1] - h)},${r1(ys[i + 1] - m[i + 1] * h)} ${r1(xs[i + 1])},${r1(ys[i + 1])}`;
  }
  return p;
}

/* ------------------------------------------------------------ atoms */

export function Delta({ value, digits = 2, invert = false }: { value: number | null | undefined; digits?: number; invert?: boolean }) {
  if (value == null || !Number.isFinite(value)) return <span className="srf-delta srf-muted">—</span>;
  if (Math.abs(value) < 0.005) return <span className="srf-delta srf-muted">flat</span>;
  const up = value > 0;
  return (
    <span className={`srf-delta ${up !== invert ? "srf-good" : "srf-bad"}`}>
      {up ? <ArrowUpRight /> : <ArrowDownRight />}
      {Math.abs(value).toFixed(digits)}%
    </span>
  );
}

export function Spark({ values, trend, className = "" }: { values: number[]; trend?: "up" | "down" | "lit"; className?: string }) {
  const clean = values.filter(Number.isFinite);
  if (clean.length < 2) return <svg className={`srf-spark ${className}`} viewBox="0 0 100 32" aria-hidden="true" />;
  const lo = Math.min(...clean);
  const hi = Math.max(...clean);
  const span = hi - lo || 1;
  const xs = clean.map((_, i) => (i / (clean.length - 1)) * 100);
  const ys = clean.map((v) => 29 - ((v - lo) / span) * 25);
  const line = linePath(xs, ys);
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className={`srf-spark ${trend ?? ""} ${className}`} aria-hidden="true">
      <path d={`${line}L100,32L0,32Z`} className="srf-spark-fill" />
      <path d={line} className="srf-spark-line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * Three states, the same on every panel: live (a steady pulse), stale (the
 * source failed and this is its last good answer: orange, slower, with the
 * time it was read) and, by its absence, failed (the panel shows Unavailable).
 */
export function LiveBadge({ at, fetching, label = "live" }: { at?: string | number; fetching?: boolean; label?: string }) {
  const now = useSecond();
  const stale = at != null && staleAt.has(String(at));
  return (
    <span className={`live-badge inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.1em] font-mono whitespace-nowrap ${stale ? "is-stale" : "text-foreground/70"}`} title={stale ? "The source is not answering right now; this is the last good answer it gave." : undefined}>
      <span className="live-dot" aria-hidden="true" />
      {stale ? "last good" : label}
      {at != null && (
        <span className="normal-case tracking-normal text-foreground/50">
          · {fetching ? "updating…" : stale ? `read ${since(at, now)}, source down` : `updated ${since(at, now)}`}
        </span>
      )}
    </span>
  );
}

/**
 * An exact number that rolls: every character that changes slides in from
 * the direction of the move, and the whole figure flashes green or red for a
 * moment. Unchanged characters stay perfectly still, so the eye goes straight
 * to what moved.
 */
export function LiveNumber({ value, format, className = "" }: { value: number | null | undefined; format: (v: number) => string; className?: string }) {
  const prev = useRef<{ v: number | null; s: string }>({ v: null, s: "" });
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const [gen, setGen] = useState(0);
  const text = value == null || !Number.isFinite(value) ? "—" : format(value);
  const before = prev.current.s;
  const dir: "up" | "down" | null = value != null && prev.current.v != null && value !== prev.current.v ? (value > prev.current.v ? "up" : "down") : null;
  useEffect(() => {
    if (dir) {
      setFlash(dir);
      setGen((g) => g + 1);
      const id = window.setTimeout(() => setFlash(null), 900);
      prev.current = { v: value ?? null, s: text };
      return () => window.clearTimeout(id);
    }
    prev.current = { v: value ?? null, s: text };
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  // align from the right so the units digits line up when the length changes
  const pad = Math.max(0, text.length - before.length);
  return (
    <span className={`live-num ${flash ? `flash-${flash}` : ""} ${className}`} aria-live="off">
      {[...text].map((ch, i) => {
        const was = before[i - pad];
        const changed = dir && was !== ch;
        return (
          <span key={changed ? `${i}-${gen}` : i} className={changed ? `roll roll-${dir}` : undefined}>
            {ch}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Per-second price flow. The window slides continuously (every animation
 * frame), each new second's price joins at the right edge, and the head of
 * the line pulses where the latest trade landed.
 */
export function LiveFlow({ series, format, height = 220, windowSec = 300 }: { series: [number, number][]; format: (v: number) => string; height?: number; windowSec?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [, frame] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return;
    let raf = 0;
    let visible = true;
    const loop = () => {
      frame((n) => (n + 1) % 1e6);
      raf = requestAnimationFrame(loop);
    };
    // redrawing 60 times a second is worth it only while the chart is on screen
    const el = ref.current;
    const io = el && "IntersectionObserver" in window
      ? new IntersectionObserver(([e]) => {
          const on = !!e?.isIntersecting;
          if (on && !visible) raf = requestAnimationFrame(loop);
          if (!on) cancelAnimationFrame(raf);
          visible = on;
        })
      : null;
    if (el && io) io.observe(el);
    raf = requestAnimationFrame(loop);
    return () => (cancelAnimationFrame(raf), io?.disconnect());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const now = Date.now();
  // the window grows with the data (30 s minimum) so the line always fills the chart
  const span = Math.min(windowSec, Math.max(30, series.length ? (now - series[0]![0]) / 1000 + 2 : 30));
  const t0 = now - span * 1000;
  const pts = series.filter((p) => p[0] >= t0 - 2000);
  const m = { t: 14, r: 72, b: 22, l: 8 };
  const iw = Math.max(40, width - m.l - m.r);
  const ih = height - m.t - m.b;
  const vals = pts.map((p) => p[1]);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (!Number.isFinite(lo)) [lo, hi] = [0, 1];
  if (hi - lo < hi * 0.0004) {
    const mid = (hi + lo) / 2;
    lo = mid * 0.9998;
    hi = mid * 1.0002;
  }
  const pad = (hi - lo) * 0.15;
  lo -= pad;
  hi += pad;
  const px = (t: number) => m.l + ((t - t0) / (span * 1000)) * iw;
  const py = (v: number) => m.t + ih - ((v - lo) / (hi - lo)) * ih;
  const xs = pts.map((p) => px(p[0]));
  const ys = pts.map((p) => py(p[1]));
  const line = linePath(xs, ys);
  const last = pts[pts.length - 1];
  const first = pts[0];
  const up = last && first ? last[1] >= first[1] : true;
  return (
    <div ref={ref} className="srf-chart live-flow">
      {width > 0 && (
        <svg width={width} height={height} className="srf-svg" role="img" aria-label={last ? `live price ${format(last[1])}` : "waiting for trades"}>
          <defs>
            <linearGradient id="flow-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--srf-accent)" stopOpacity="0.3" />
              <stop offset="100%" stopColor="var(--srf-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((k) => {
            const v = lo + (hi - lo) * k;
            return (
              <g key={k}>
                <line x1={m.l} x2={m.l + iw} y1={py(v)} y2={py(v)} className="srf-grid" />
                <text x={m.l + iw + 8} y={py(v)} dy="0.32em" className="srf-ylab">
                  {format(v)}
                </text>
              </g>
            );
          })}
          {[1, 0.75, 0.5, 0.25].map((f) => {
            const s = Math.round(span * f);
            return (
              <text key={f} x={px(now - s * 1000)} y={height - 6} textAnchor={f === 1 ? "start" : "middle"} className="srf-xlab">
                −{s >= 60 ? `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ""}` : `${s}s`}
              </text>
            );
          })}
          <text x={m.l + iw} y={height - 6} textAnchor="end" className="srf-xlab">now</text>
          {pts.length > 1 && (
            <>
              <path d={`${line}L${xs[xs.length - 1]},${m.t + ih}L${xs[0]},${m.t + ih}Z`} fill="url(#flow-fill)" />
              <path d={line} className={`srf-line flow-line ${up ? "" : "is-down"}`} />
            </>
          )}
          {last && (
            <g>
              <line x1={m.l} x2={m.l + iw} y1={py(last[1])} y2={py(last[1])} className="flow-level" />
              <circle cx={px(last[0])} cy={py(last[1])} r={10} className="flow-halo" />
              <circle cx={px(last[0])} cy={py(last[1])} r={4} className="srf-ptc" />
            </g>
          )}
        </svg>
      )}
      {!last && <p className="srf-empty">connecting to the order book…</p>}
    </div>
  );
}

export function Panel({
  title,
  sub,
  actions,
  children,
  className = "",
  pad = true,
  i = 0,
  source,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  pad?: boolean;
  i?: number;
  /** where the panel's figures come from: one line at its foot, the same place on every card */
  source?: ReactNode;
}) {
  return (
    <section className={`srf-card srf-reveal ${pad ? "srf-pad" : ""} ${className}`} style={{ "--i": i } as CSSProperties}>
      {(title || actions) && (
        <header className={`srf-chead ${pad ? "" : "px-4 sm:px-6 pt-5"}`}>
          <div>
            {title && <h2 className="srf-ctitle">{title}</h2>}
            {sub && <p className="srf-csub">{sub}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
      {source && <p className={`srf-source ${pad ? "" : "px-4 sm:px-6 pb-4"}`}>Source: {source}</p>}
      {title && <Feedback panel={nodeText(title)} pad={pad} />}
    </section>
  );
}

export function Skeleton({ rows = 5, className = "" }: { rows?: number; className?: string }) {
  return (
    <div className={`space-y-3 ${className}`} aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-3.5 rounded-full srf-shimmer" style={{ width: `${92 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

export function Unavailable({ error, onRetry }: { error?: unknown; onRetry?: () => void }) {
  return (
    <div className="py-8 text-center">
      <p className="font-display text-[19px] text-foreground/85">The wire is quiet for a moment.</p>
      <p className="mt-1.5 text-[13px] text-foreground/45 max-w-sm mx-auto">
        {error instanceof Error ? error.message : "The source did not answer."} It retries on its own.
      </p>
      {onRetry && (
        <button onClick={onRetry} className="srf-clear mt-2 inline-flex items-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> try now
        </button>
      )}
    </div>
  );
}

export function Kpi({
  label,
  value,
  foot,
  spark,
  trend,
  i = 0,
  on,
  onClick,
  live,
}: {
  live?: boolean;
  label: string;
  value: ReactNode;
  foot?: ReactNode;
  spark?: number[];
  trend?: "up" | "down" | "lit";
  i?: number;
  on?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick, "aria-pressed": on } : {})}
      className={`srf-kpi srf-reveal${on ? " on" : ""}`}
      style={{ "--i": i } as CSSProperties}
    >
      <span className="srf-kpi-top">
        <span className="srf-kpi-label" title={label}>{label}</span>
        {onClick && (
          <span aria-hidden="true" className={`srf-kpi-radio${on ? " on" : ""}`}>
            <span className="srf-kpi-radio-dot" />
          </span>
        )}
      </span>
      <FitValue>{value}</FitValue>
      {foot && <span className="srf-kpi-foot">{foot}</span>}
      {spark ? <Spark values={spark} trend={trend} className={live ? "live" : ""} /> : <span className="h-4" />}
    </Tag>
  );
}

/** Exact figures can be long: the value scales down to fit its card, never clipping or wrapping. */
function FitValue({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    el.style.fontSize = "";
    const avail = el.clientWidth;
    const need = el.scrollWidth;
    if (need > avail && avail > 0) {
      const base = parseFloat(getComputedStyle(el).fontSize);
      el.style.fontSize = `${Math.max(12, Math.floor(base * (avail / need) * 0.98))}px`;
    }
  };
  useLayoutEffect(fit);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    // a number that counts up (TweenNumber, LiveNumber) grows inside a box of fixed width: refit as its text changes
    let queued = 0;
    const mo = new MutationObserver(() => {
      if (!queued) queued = requestAnimationFrame(() => ((queued = 0), fit()));
    });
    mo.observe(el, { childList: true, characterData: true, subtree: true });
    return () => (ro.disconnect(), mo.disconnect(), cancelAnimationFrame(queued));
  }, []);
  return (
    <span ref={ref} className="srf-kpi-value whitespace-nowrap">
      {children}
    </span>
  );
}

export function TweenNumber({ value, format }: { value: number | null | undefined; format: (v: number) => string }) {
  const v = useTween(value ?? 0);
  return <>{value == null || !Number.isFinite(value) ? "—" : format(v)}</>;
}

/* ------------------------------------------------------------ tooltip */

export function Tip({ show, x, y, box, width = 210, children }: { show: boolean; x: number; y: number; box: number; width?: number; children: ReactNode }) {
  const left = Math.round(Math.max(0, Math.min(x + 14 + width > box ? x - 14 - width : x + 14, box - width)));
  return (
    <div aria-hidden="true" className={`srf-tip glide${show ? " show" : ""}`} style={{ width, transform: `translate(${left}px, ${Math.round(y)}px)` }}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------ area chart */

export interface Series {
  label: string;
  points: [number, number][];
  ghost?: boolean;
}

export function AreaChart({
  series,
  format,
  xFormat = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
  height = 300,
  log = false,
}: {
  series: Series[];
  format: (v: number) => string;
  xFormat?: (t: number) => string;
  height?: number;
  log?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const main = series.find((s) => !s.ghost) ?? series[0];
  const pts = main?.points ?? [];
  const compact = width < 520;
  const m = { t: 16, r: 12, b: 28, l: compact ? 50 : 64 };
  const iw = Math.max(40, width - m.l - m.r);
  const ih = height - m.t - m.b;

  const all = series.flatMap((s) => s.points.map((p) => p[1])).filter(Number.isFinite);
  const tf = (v: number) => (log ? Math.log10(Math.max(v, 1e-9)) : v);
  let lo = Math.min(...all.map(tf));
  let hi = Math.max(...all.map(tf));
  if (!Number.isFinite(lo)) [lo, hi] = [0, 1];
  const padY = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
  lo -= padY;
  hi += padY;
  const x0 = pts[0]?.[0] ?? 0;
  const x1 = pts[pts.length - 1]?.[0] ?? 1;
  const px = (t: number) => m.l + ((t - x0) / (x1 - x0 || 1)) * iw;
  const py = (v: number) => m.t + ih - ((tf(v) - lo) / (hi - lo || 1)) * ih;

  // Draw-in animation: grow the clip from left to right on first data.
  const [drawn, setDrawn] = useState(reducedMotion());
  useEffect(() => {
    if (pts.length && !drawn) {
      const id = requestAnimationFrame(() => setDrawn(true));
      return () => cancelAnimationFrame(id);
    }
  }, [pts.length, drawn]);

  const yTicks = useMemo(() => {
    const out: number[] = [];
    for (let k = 0; k <= 4; k++) {
      const t = lo + ((hi - lo) * k) / 4;
      out.push(log ? 10 ** t : t);
    }
    return out;
  }, [lo, hi, log]);

  const xTicks = useMemo(() => {
    const n = compact ? 3 : 6;
    return Array.from({ length: n }, (_, k) => x0 + ((x1 - x0) * k) / (n - 1));
  }, [x0, x1, compact]);

  const scrub = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const t = x0 + ((e.clientX - box.left) / box.width) * (x1 - x0);
    let best = 0;
    for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[best][0] - t)) best = i;
    setHover(best);
  };

  const hp = hover != null ? pts[hover] : null;

  return (
    <div ref={ref} className="srf-chart">
      {width > 0 && pts.length > 1 && (
        <svg width={width} height={height} className="srf-svg" role="img" aria-label={chartSummary(main.label, pts, format)}>
          <defs>
            <linearGradient id={`g-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--srf-accent)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--srf-accent)" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`c-${uid}`}>
              <rect
                x={m.l - 2}
                y={0}
                width={drawn ? iw + 4 : 0}
                height={height}
                style={{ transition: "width 1100ms cubic-bezier(0.22,1,0.36,1)" }}
              />
            </clipPath>
          </defs>
          {yTicks.map((t, k) => (
            <g key={k}>
              <line x1={m.l} x2={m.l + iw} y1={py(t)} y2={py(t)} className={k === 0 ? "srf-grid0" : "srf-grid"} />
              <text x={m.l - 8} y={py(t)} dy="0.32em" textAnchor="end" className="srf-ylab">
                {format(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t, k) => (
            <text key={k} x={px(t)} y={height - 8} textAnchor={k === 0 ? "start" : k === xTicks.length - 1 ? "end" : "middle"} className="srf-xlab">
              {xFormat(t)}
            </text>
          ))}
          <g clipPath={`url(#c-${uid})`}>
            {series.map((s) => {
              const line = linePath(s.points.map((p) => px(p[0])), s.points.map((p) => py(p[1])));
              return s.ghost ? (
                <path key={s.label} d={line} className="srf-ghost" />
              ) : (
                <g key={s.label}>
                  <path d={`${line}L${px(s.points[s.points.length - 1][0])},${m.t + ih}L${px(s.points[0][0])},${m.t + ih}Z`} fill={`url(#g-${uid})`} />
                  <path d={line} className="srf-line draw-in" pathLength={1} />
                </g>
              );
            })}
          </g>
          <g className={`srf-readout${hp ? "" : " off"}`}>
            {hp && (
              <>
                <line x1={px(hp[0])} x2={px(hp[0])} y1={m.t} y2={m.t + ih} className="srf-cross" />
                <circle cx={px(hp[0])} cy={py(hp[1])} r={4.5} className="srf-ptc" />
              </>
            )}
          </g>
          <rect
            x={m.l}
            y={m.t}
            width={iw}
            height={ih}
            fill="transparent"
            className="srf-hit"
            onPointerMove={scrub}
            onPointerDown={scrub}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
      )}
      {hp && (
        <Tip show box={width} x={px(hp[0])} y={m.t}>
          <p className="srf-tip-k">{xFormat(hp[0])}</p>
          <p className="srf-tip-title">{format(hp[1])}</p>
          {hover! > 0 && (
            <div className="srf-tip-foot">
              since start <Delta value={((hp[1] - pts[0][1]) / pts[0][1]) * 100} />
            </div>
          )}
        </Tip>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ donut */

export function Donut({ items, format, center, centerValue }: { items: { label: string; value: number }[]; format: (v: number) => string; center?: string; centerValue?: string }) {
  const SIZE = 210;
  const C = SIZE / 2;
  const RO = 96;
  const RI = 66;
  const [hot, setHot] = useState<number | null>(null);
  const sweepIn = useTween(1, 900);
  const total = items.reduce((s, i) => s + Math.max(0, i.value), 0);
  let a = -Math.PI / 2;
  const pt = (r: number, t: number) => `${(C + r * Math.cos(t)).toFixed(2)},${(C + r * Math.sin(t)).toFixed(2)}`;
  const arcs = items.map((it) => {
    const sw = total > 0 ? Math.min((Math.max(0, it.value) / total) * Math.PI * 2 * sweepIn, Math.PI * 2 - 0.001) : 0;
    const a0 = a + (sw > 0.08 ? 0.012 : 0);
    a += sw;
    return { a0, a1: a - (sw > 0.08 ? 0.012 : 0), sw };
  });
  const focus = hot != null ? items[hot] : null;
  return (
    <div className="srf-donut">
      <div className="srf-donut-c" style={{ width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} className="srf-svg" role="img" aria-label={items.map((i) => `${i.label} ${format(i.value)}`).join("; ")}>
          {arcs.map((arc, i) => {
            if (arc.sw < 0.004) return null;
            const r = hot === i ? RO + 5 : RO;
            const large = arc.a1 - arc.a0 > Math.PI ? 1 : 0;
            return (
              <path
                key={items[i].label}
                d={`M${pt(r, arc.a0)}A${r},${r} 0 ${large} 1 ${pt(r, arc.a1)}L${pt(RI, arc.a1)}A${RI},${RI} 0 ${large} 0 ${pt(RI, arc.a0)}Z`}
                fill={`var(--srf-cat-${(i % 8) + 1})`}
                className={`srf-arc${hot != null && hot !== i ? " dim" : ""}`}
                onPointerEnter={() => setHot(i)}
                onPointerLeave={() => setHot(null)}
              />
            );
          })}
        </svg>
        <div className="srf-hole">
          <span className="srf-hole-k">{focus ? focus.label : center ?? "total"}</span>
          <span className="srf-hole-v">{focus ? format(focus.value) : centerValue ?? format(total)}</span>
          <span className="srf-hole-s">{focus && total ? `${((focus.value / total) * 100).toFixed(1)}% share` : centerValue ? items[0]?.label : `${items.length} parts`}</span>
        </div>
      </div>
      <ul className="srf-legend">
        {items.map((it, i) => (
          <li key={it.label}>
            <button
              type="button"
              className={`srf-li${hot === i ? " on" : ""}${hot != null && hot !== i ? " dim" : ""}`}
              onPointerEnter={() => setHot(i)}
              onPointerLeave={() => setHot(null)}
              onFocus={() => setHot(i)}
              onBlur={() => setHot(null)}
            >
              <span className="srf-li-sw" style={{ background: `var(--srf-cat-${(i % 8) + 1})` }} />
              <span className="srf-li-name">{it.label}</span>
              <span className="srf-li-val">{format(it.value)}</span>
              <span className="srf-li-pct">{total ? `${((it.value / total) * 100).toFixed(1)}%` : "—"}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------ bar list */

export function BarList({
  items,
  format,
  onPick,
  active,
}: {
  items: { key: string; label: ReactNode; value: number; mark?: number | null; note?: ReactNode }[];
  format: (v: number) => string;
  onPick?: (key: string) => void;
  active?: string | null;
}) {
  const [on, setOn] = useState(reducedMotion());
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const peak = Math.max(1e-9, ...items.map((i) => Math.max(Math.abs(i.value), Math.abs(i.mark ?? 0))));
  return (
    <div className="srf-tasks">
      <ul>
        {items.map((it) => (
          <li
            key={it.key}
            className={`srf-task${active === it.key ? " on" : ""}${onPick ? " cursor-pointer" : ""}`}
            onClick={onPick ? () => onPick(it.key) : undefined}
          >
            <span className="srf-t-name">{it.label}</span>
            <span aria-hidden="true" className="srf-t-bar">
              <span className={`srf-t-fill${it.value < 0 ? " neg" : ""}`} style={{ width: on ? `${(Math.abs(it.value) / peak) * 100}%` : 0 }} />
              {it.mark != null && <span className="srf-t-mark" style={{ left: on ? `calc(${(Math.abs(it.mark) / peak) * 100}% - 1px)` : 0 }} />}
            </span>
            <span className="srf-t-nums">
              <span className="srf-t-n">{format(it.value)}</span>
              {it.note && <span className="srf-t-d">{it.note}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------ table */

export interface Column<T> {
  key: string;
  label: string;
  right?: boolean;
  sort?: (r: T) => number | string | null;
  /** what goes in an exported file for this column, when the sort value is not the plain figure */
  value?: (r: T) => string | number | boolean | null;
  render: (r: T) => ReactNode;
}

export function SortTable<T>({
  rows,
  columns,
  rowKey,
  initial,
  page = 15,
  search,
  tools,
  onRow,
  activeKey,
  empty = "Nothing matches.",
  exportName,
  exportSource,
}: {
  exportName?: string;
  exportSource?: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  initial: { key: string; dir: 1 | -1 };
  page?: number;
  search?: (r: T) => string;
  tools?: ReactNode;
  onRow?: (r: T) => void;
  activeKey?: string | null;
  empty?: string;
}) {
  const [sort, setSort] = useState(initial);
  const [q, setQ] = useState("");
  const [p, setP] = useState(0);
  const needle = q.trim().toLowerCase();
  const filtered = useMemo(() => (needle && search ? rows.filter((r) => search(r).toLowerCase().includes(needle)) : rows), [rows, needle, search]);
  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sort) return filtered;
    const get = col.sort;
    return [...filtered].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === "string" ? x.localeCompare(String(y)) : (x as number) - (y as number)) * sort.dir;
    });
  }, [filtered, columns, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / page));
  const cur = Math.min(p, pages - 1);
  const visible = sorted.slice(cur * page, cur * page + page);

  // re-sorting: each row slides from where it was to where it lands (first, last, invert, play)
  const body = useRef<HTMLTableSectionElement>(null);
  const tops = useRef(new Map<string, number>());
  const sortSig = `${sort.key}:${sort.dir}`;
  const lastSig = useRef(sortSig);
  useLayoutEffect(() => {
    const rows = [...(body.current?.querySelectorAll<HTMLTableRowElement>("tr[data-k]") ?? [])];
    const next = new Map(rows.map((tr) => [tr.dataset.k!, tr.offsetTop]));
    if (lastSig.current !== sortSig && !reducedMotion()) {
      for (const tr of rows) {
        const was = tops.current.get(tr.dataset.k!);
        const now = next.get(tr.dataset.k!)!;
        if (was != null && was !== now) tr.animate([{ transform: `translateY(${was - now}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
        else if (was == null) tr.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
      }
    }
    tops.current = next;
    lastSig.current = sortSig;
  });
  const exportRows = () => sorted.map((r) => Object.fromEntries(columns.map((c) => [c.label || c.key, c.value ? c.value(r) : c.sort ? c.sort(r) : nodeText(c.render(r))])));
  return (
    <>
      <div className="srf-t-toolbar pt-0">
        <div className="srf-t-tools">
          <TableExport name={exportName ?? (typeof document !== "undefined" ? document.title.split(" · ")[0]! : "table")} rows={exportRows} source={exportSource} />
        </div>
      </div>
      {(search || tools) && (
        <div className="srf-t-toolbar pt-0">
          <div className="srf-t-tools">
            {search && (
              <label className="srf-search">
                <Search />
                <span className="srf-sr">Search</span>
                <input
                  type="search"
                  value={q}
                  placeholder="Search"
                  onChange={(e) => {
                    setQ(e.target.value);
                    setP(0);
                  }}
                />
              </label>
            )}
            {tools}
          </div>
        </div>
      )}
      <div className="srf-t-wrap">
        <table className="srf-table">
          <thead>
            <tr>
              {columns.map((c, i) => {
                const active = sort.key === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
                    className={`srf-th${c.right ? " r" : ""}${i === 0 ? " c1" : ""}${i === columns.length - 1 ? " cl" : ""}`}
                  >
                    {c.sort ? (
                      <button
                        type="button"
                        className={`srf-sort${active ? " on" : ""}${c.right ? " r" : ""}`}
                        onClick={() => {
                          setSort((s) => (s.key === c.key ? { key: c.key, dir: s.dir === 1 ? -1 : 1 } : { key: c.key, dir: c.right ? -1 : 1 }));
                          setP(0);
                        }}
                      >
                        {c.label}
                        <svg viewBox="0 0 8 12" className="srf-glyph" aria-hidden="true">
                          <path d="M4 1 7 5H1Z" className={active && sort.dir === 1 ? "on" : ""} />
                          <path d="M4 11 1 7h6Z" className={active && sort.dir === -1 ? "on" : ""} />
                        </svg>
                      </button>
                    ) : (
                      <span className={`srf-sort${c.right ? " r" : ""}`}>{c.label}</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody ref={body}>
            {visible.map((r) => (
              <tr
                key={rowKey(r)}
                data-k={rowKey(r)}
                className={`${onRow ? "cursor-pointer" : ""}${activeKey === rowKey(r) ? " is-active" : ""}`}
                onClick={onRow ? () => onRow(r) : undefined}
              >
                {columns.map((c, i) =>
                  i === 0 ? (
                    <th key={c.key} scope="row" className="srf-cell-name">
                      {c.render(r)}
                    </th>
                  ) : (
                    <td key={c.key} className={`srf-td${c.right ? " r" : ""}${i === columns.length - 1 ? " cl" : ""}`}>
                      {c.render(r)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {sorted.length === 0 && (
          <div className="srf-empty-box">
            <p className="srf-empty-t">{empty}</p>
          </div>
        )}
      </div>
      <div className="srf-t-foot">
        <p className="srf-count">
          {sorted.length ? `${cur * page + 1}–${cur * page + visible.length} of ${sorted.length}` : "0 rows"}
        </p>
        <div className="srf-pages">
          <span className="srf-page-n">
            Page {cur + 1} of {pages}
          </span>
          <button type="button" className="srf-pager" disabled={cur === 0} onClick={() => setP(cur - 1)}>
            Previous
          </button>
          <button type="button" className="srf-pager" disabled={cur >= pages - 1} onClick={() => setP(cur + 1)}>
            Next
          </button>
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------ news */

export function NewsList({
  items,
  loading,
  error,
  onRetry,
  limit = 12,
  dense = false,
  lead = false,
}: {
  items?: NewsItem[];
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  limit?: number;
  dense?: boolean;
  lead?: boolean;
}) {
  if (loading && !items) return <Skeleton rows={limit > 6 ? 8 : 5} className="py-2" />;
  if (error && !items) return <Unavailable error={error} onRetry={onRetry} />;
  if (!items?.length) return <p className="text-[13px] text-foreground/45 py-6 text-center">No coverage in this window yet.</p>;
  return (
    <ol className="stagger">
      {items.slice(0, limit).map((n, i) => (
        <li key={n.url} style={{ "--i": Math.min(i, 10) } as CSSProperties} className="cv-row border-b border-foreground/[0.06] last:border-0">
          <a
            href={n.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            onClick={readHere(n)}
            className={`group grid grid-cols-[1fr_auto] gap-x-4 ${dense ? "py-2.5" : "py-3.5"}`}
          >
            <span
              className={`${
                lead && i === 0 ? "font-display text-[22px] leading-[1.15] tracking-[-0.02em]" : dense ? "text-[13.5px] leading-snug" : "text-[14.5px] leading-snug"
              } text-foreground/85 group-hover:text-foreground transition-colors`}
            >
              {n.title}
              <ArrowUpRight className="inline w-3.5 h-3.5 ml-1 -mt-0.5 text-foreground/0 group-hover:text-[hsl(var(--gold-mid))] transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
            <span className="text-[12px] font-mono text-foreground/35 whitespace-nowrap pt-0.5">{ago(n.published)}</span>
            {n.original && n.original !== n.title && <span className="col-span-2 mt-1 text-[12.5px] text-foreground/50 leading-snug" lang="und">{n.original}</span>}
            <span className="col-span-2 mt-1 text-[12px] uppercase tracking-[0.14em] text-foreground/70 truncate">{n.source}<OwnerTag source={n.source} /></span>
          </a>
          <OtherSides item={n} />
        </li>
      ))}
    </ol>
  );
}

interface CounterData {
  items: (NewsItem & { summary: string | null })[];
  via: string;
  read: number;
}

/**
 * "The other side": under a story that involves other nations, one quiet
 * line offering what each of those nations' own press says. A tap opens it
 * in place: their closest matching story, its opening lines and a read-more
 * link to the original. Nothing loads until it is asked for.
 */
function OtherSides({ item }: { item: NewsItem }) {
  const sides = useMemo(() => sidesFor(item.title, item.source), [item.title, item.source]);
  const [open, setOpen] = useState<string | null>(null);
  if (!sides.length) return null;
  const side = sides.find((s) => s.iso2 === open);
  return (
    <div className="sides pb-3 -mt-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] uppercase tracking-[0.14em] text-foreground/60 mr-1">the other side</span>
        {sides.map((s) => (
          <button
            key={s.iso2}
            type="button"
            className="side-chip"
            aria-expanded={open === s.iso2}
            onClick={() => setOpen(open === s.iso2 ? null : s.iso2)}
          >
            <span aria-hidden="true">{flag(s.iso2)}</span> {possessive(s.name)} press
          </button>
        ))}
      </div>
      {side && <OtherSide side={side} q={item.title} />}
    </div>
  );
}

const possessive = (name: string) => (name === "United States" ? "US" : name === "United Kingdom" ? "UK" : `${name}${name.endsWith("s") ? "’" : "’s"}`);

function OtherSide({ side, q }: { side: Side; q: string }) {
  const feed = useFeed<CounterData>("counter", { country: side.iso2, q });
  const items = feed.data?.data.items;
  return (
    <div className="side-pane mt-2.5" role="region" aria-label={`${side.name}: their own press`}>
      {feed.isLoading ? (
        <Skeleton rows={2} className="py-1" />
      ) : feed.error ? (
        <Unavailable error={feed.error} onRetry={feed.refetch} />
      ) : !items?.length ? (
        <p className="text-[13px] text-foreground/70">
          {possessive(side.name)} own newsrooms ({feed.data?.data.via}) have nothing on this story right now.
        </p>
      ) : (
        <>
          <p className="text-[12px] uppercase tracking-[0.14em] text-[#CECDC3] mb-2">
            {flag(side.iso2)} what {possessive(side.name)} own press says
          </p>
          <ul className="grid gap-3">
            {items.map((x) => (
              <li key={x.url}>
                <p className="text-[14.5px] leading-snug text-foreground/90">{x.title}</p>
                {x.summary && <p className="mt-1 text-[13px] leading-relaxed text-foreground/70 line-clamp-2">{x.summary}</p>}
                <p className="mt-1.5 flex items-center gap-3 text-[12px]">
                  <span className="uppercase tracking-[0.14em] text-foreground/65">{x.source}</span>
                  <span className="font-mono text-foreground/50">{ago(x.published)}</span>
                  <a className="side-more" href={x.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" onClick={readHere(x)}>
                    read here <ArrowUpRight className="inline w-3 h-3" />
                  </a>
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Who owns the voice: a small tag after a newsroom's name (state, state-funded, public, private); nothing when unknown. */
export function OwnerTag({ source }: { source: string }) {
  const o = ownerOf(source);
  if (!o) return null;
  return (
    <span className={`owner-tag is-${o}`} title={`${source}: ${o === "state" ? "run or editorially controlled by a government" : o === "state-funded" ? "paid for by a government, with stated editorial independence" : o === "public" ? "public-service broadcaster, independent by law or charter" : "privately owned"}. How these are assigned: /methodology#ownership`}>
      {OWNER_LABEL[o]}
    </span>
  );
}

/** A figure with the year it describes: more than three years old, it is dimmed and says so. */
export function Aged({ year, children }: { year?: string | number | null; children: ReactNode }) {
  const y = Number(year);
  const old = Number.isFinite(y) && y > 1900 && y < new Date().getUTCFullYear() - 3;
  return (
    <span className={old ? "srf-old" : undefined} title={old ? `From ${y}: more than three years old, the latest this country has reported` : undefined}>
      {children}
      {year ? <span className="srf-dim"> · {year}{old ? " (old)" : ""}</span> : null}
    </span>
  );
}

/** What a screen reader hears for a line chart: start, end, the change, and the high and low. */
export function chartSummary(label: string, pts: [number, number][], format: (v: number) => string): string {
  if (!pts.length) return `${label}: no data`;
  const first = pts[0]![1], last = pts[pts.length - 1]![1];
  let hi = pts[0]!, lo = pts[0]!;
  for (const p of pts) { if (p[1] > hi[1]) hi = p; if (p[1] < lo[1]) lo = p; }
  const ch = first ? ((last / first - 1) * 100) : 0;
  const when = (t: number) => (t > 1e11 ? new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "");
  return `${label}: from ${format(first)} to ${format(last)}, ${ch >= 0 ? "up" : "down"} ${Math.abs(ch).toFixed(1)}% over the period; high ${format(hi[1])}${when(hi[0]) ? ` on ${when(hi[0])}` : ""}, low ${format(lo[1])}${when(lo[0]) ? ` on ${when(lo[0])}` : ""}.`;
}

/**
 * "Something wrong here?": one anonymous line to the owner about this panel
 * (wrong, broken, missing source). Nothing about the sender is sent; see
 * /api/feedback.
 */
function Feedback({ panel, pad }: { panel: string; pad: boolean }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("wrong");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    try {
      const res = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page: location.pathname + location.search, panel, kind, note }) });
      setState(res.ok ? "sent" : "failed");
    } catch {
      setState("failed");
    }
  };
  return (
    <div className={`srf-fb ${pad ? "" : "px-4 sm:px-6 pb-4"}`}>
      {!open ? (
        <button type="button" className="srf-fb-open" onClick={() => setOpen(true)}>something wrong here?</button>
      ) : state === "sent" ? (
        <p className="srf-fb-done">Thank you. It went to the person who runs Bosley, with nothing about you.</p>
      ) : (
        <form className="srf-fb-form" onSubmit={send}>
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="what is wrong">
            <option value="wrong">a figure looks wrong</option>
            <option value="broken">it is broken or empty</option>
            <option value="missing source">a source is missing</option>
            <option value="other">something else</option>
          </select>
          <input type="text" maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="a few words (optional)" aria-label="a few words" />
          <button type="submit" disabled={state === "sending"}>{state === "sending" ? "sending…" : "send"}</button>
          <button type="button" className="srf-fb-x" onClick={() => setOpen(false)} aria-label="close">×</button>
          {state === "failed" && <span className="srf-fb-err">could not send; try again in a minute</span>}
        </form>
      )}
    </div>
  );
}
