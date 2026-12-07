import { useMemo, useState } from "react";
import { chartSummary } from "./kit";
import type { KeyboardEvent, PointerEvent } from "react";
import { linePath, useWidth } from "./kit";

export interface ChartMove {
  t: string;
  pct: number;
  sigmas: number;
  gap: number | null;
  session: number | null;
  when: string;
  close: number;
  prev: number;
}

const day = (t: string) => new Date(`${t}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * A year of daily closes with the unusual days marked: a gold-rimmed arrow
 * up for a jump, down for a dump. Markers are real buttons (tab to them,
 * Enter opens the day); the line itself answers the pointer with the close
 * for any day.
 */
export function MoveChart({
  bars,
  moves,
  format,
  selected,
  onSelect,
  height = 300,
  label,
}: {
  bars: [string, number][];
  moves: ChartMove[];
  format: (v: number) => string;
  selected: string | null;
  onSelect: (t: string | null) => void;
  height?: number;
  label: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [seen, setSeen] = useState<Set<string>>(() => new Set());
  const compact = width < 520;
  const m = { t: 26, r: 14, b: 26, l: compact ? 52 : 66 };
  const iw = Math.max(40, width - m.l - m.r);
  const ih = height - m.t - m.b;

  const { px, py, path, area, ticks, index } = useMemo(() => {
    const ys = bars.map((b) => b[1]);
    let lo = Math.min(...ys);
    let hi = Math.max(...ys);
    const pad = (hi - lo) * 0.1 || Math.abs(hi) * 0.05 || 1;
    lo -= pad;
    hi += pad;
    const px = (i: number) => m.l + (i / Math.max(1, bars.length - 1)) * iw;
    const py = (v: number) => m.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
    const xs = bars.map((_, i) => px(i));
    const yv = bars.map((b) => py(b[1]));
    const path = linePath(xs, yv);
    const area = `${path} L ${xs.at(-1)} ${m.t + ih} L ${xs[0]} ${m.t + ih} Z`;
    const ticks = Array.from({ length: 5 }, (_, k) => lo + ((hi - lo) * (k + 0.5)) / 5);
    const index = new Map(bars.map((b, i) => [b[0], i]));
    return { px, py, path, area, ticks, index };
  }, [bars, iw, ih, m.l, m.t]);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left - m.l) / iw) * (bars.length - 1));
    setHover(i >= 0 && i < bars.length ? i : null);
  };
  const months = useMemo(() => {
    const out: { i: number; text: string }[] = [];
    let last = "";
    bars.forEach((b, i) => {
      const k = b[0].slice(0, 7);
      if (k !== last) {
        last = k;
        if (i > 0) out.push({ i, text: new Date(`${b[0]}T12:00:00Z`).toLocaleDateString("en-GB", { month: "short" }) });
      }
    });
    const every = Math.ceil(out.length / (compact ? 4 : 8));
    return out.filter((_, k) => k % every === 0);
  }, [bars, compact]);

  const h = hover != null ? bars[hover] : null;
  return (
    <div ref={ref} className="move-chart relative w-full">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`${chartSummary(label, bars.map((b) => [Date.parse(`${b[0]}T00:00:00Z`), b[1]] as [number, number]), format)} ${moves.length} unusual days are marked; each is a button below the chart.`} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          <defs>
            <linearGradient id="mc-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#CECDC3" stopOpacity="0.26" />
              <stop offset="1" stopColor="#CECDC3" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={m.l + iw} y1={py(v)} y2={py(v)} className="mc-grid" />
              <text x={m.l - 8} y={py(v) + 4} textAnchor="end" className="mc-axis">{Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("en-US") : format(v)}</text>
            </g>
          ))}
          {months.map((t) => (
            <text key={t.i} x={px(t.i)} y={height - 6} textAnchor="middle" className="mc-axis">{t.text}</text>
          ))}
          <path d={area} fill="url(#mc-fill)" />
          <path d={path} className="mc-line draw-in" pathLength={1} />
          {h && hover != null && (
            <g pointerEvents="none">
              <line x1={px(hover)} x2={px(hover)} y1={m.t} y2={m.t + ih} className="mc-cross" />
              <circle cx={px(hover)} cy={py(h[1])} r={4} className="mc-dot" />
            </g>
          )}
          {moves.map((mv, k) => {
            const i = index.get(mv.t);
            if (i == null) return null;
            const up = mv.pct > 0;
            const x = px(i);
            const y = py(mv.close);
            const on = selected === mv.t;
            const tip = up ? y - 15 : y + 15;
            const d = up ? `M ${x} ${tip - 7} L ${x + 7} ${tip + 5} L ${x - 7} ${tip + 5} Z` : `M ${x} ${tip + 7} L ${x + 7} ${tip - 5} L ${x - 7} ${tip - 5} Z`;
            return (
              <g
                key={mv.t}
                role="button"
                tabIndex={0}
                aria-pressed={on}
                aria-label={`${day(mv.t)}: ${up ? "jumped" : "dumped"} ${(Math.abs(mv.pct) * 100).toFixed(2)} percent, ${mv.when}`}
                // marks land after the line has drawn; a day of three normal days or more pulses until first looked at
                className={`mc-mark mark-in ${up ? "up" : "down"}${on ? " on" : ""}${(mv as { sigmas?: number }).sigmas != null && (mv as { sigmas?: number }).sigmas! >= 3 && !seen.has(mv.t) ? " is-big" : ""}`}
                style={{ "--k": k } as React.CSSProperties}
                onPointerEnter={() => setSeen((s) => (s.has(mv.t) ? s : new Set(s).add(mv.t)))}
                onClick={() => onSelect(on ? null : mv.t)}
                onKeyDown={(e: KeyboardEvent<SVGGElement>) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(on ? null : mv.t);
                  }
                }}
              >
                <line x1={x} x2={x} y1={y} y2={tip} className="mc-stem" />
                <circle cx={x} cy={tip} r={16} fill="transparent" />
                <path d={d} />
              </g>
            );
          })}
        </svg>
      )}
      {h && hover != null && (
        <p className="mc-tip" aria-hidden="true">
          <span>{day(h[0])}</span> <strong>{format(h[1])}</strong>
        </p>
      )}
    </div>
  );
}
