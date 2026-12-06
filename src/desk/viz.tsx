import { useMemo, useState } from "react";
import { WORLD } from "./worldmap";
import { flag } from "./format";

/**
 * Three charts the desks share, each picked for the question it answers:
 *  - Treemap: what share of a whole each part holds (217 countries read as areas, not as a ring);
 *  - Scatter: where each country sits on two measures at once, with quadrants named;
 *  - ValueMap: the same measure for every country, on the map, so geography shows.
 * Plain SVG, no library, sized by viewBox so they scale with their card.
 */

const CATS = ["#CECDC3", "#DA702C", "#879A39", "#CE5D97", "#D0A215", "#3AA99F", "#8B7EC8", "#878580"];

/* ------------------------------------------------------------------ treemap */

interface Cell { key: string; label: string; value: number; group: string; href?: string }
type Rect = { x: number; y: number; w: number; h: number };

/** Squarified layout (Bruls, Huizing, van Wijk): rows of cells kept close to square. */
function squarify(values: number[], box: Rect): Rect[] {
  const total = values.reduce((a, b) => a + b, 0);
  const area = values.map((v) => (v / total) * box.w * box.h);
  const out: Rect[] = [];
  let { x, y, w, h } = box;
  let i = 0;
  const worst = (row: number[], side: number) => {
    const s = row.reduce((a, b) => a + b, 0);
    const mx = Math.max(...row), mn = Math.min(...row);
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };
  while (i < area.length) {
    const side = Math.min(w, h);
    const row = [area[i]!];
    let j = i + 1;
    while (j < area.length && worst([...row, area[j]!], side) <= worst(row, side)) row.push(area[j++]!);
    const s = row.reduce((a, b) => a + b, 0);
    if (w >= h) {
      const cw = s / h;
      let yy = y;
      for (const a of row) { out.push({ x, y: yy, w: cw, h: a / cw }); yy += a / cw; }
      x += cw; w -= cw;
    } else {
      const ch = s / w;
      let xx = x;
      for (const a of row) { out.push({ x: xx, y, w: a / ch, h: ch }); xx += a / ch; }
      y += ch; h -= ch;
    }
    i = j;
  }
  return out;
}

export function Treemap({ cells, format, height = 340 }: { cells: Cell[]; format: (v: number) => string; height?: number }) {
  const W = 1000, H = (height / 600) * 1000 * 0.6;
  const sorted = useMemo(() => [...cells].filter((c) => c.value > 0).sort((a, b) => b.value - a.value), [cells]);
  const rects = useMemo(() => squarify(sorted.map((c) => c.value), { x: 0, y: 0, w: W, h: H }), [sorted, H]);
  const groups = useMemo(() => [...new Set(sorted.map((c) => c.group))], [sorted]);
  const total = sorted.reduce((a, c) => a + c.value, 0);
  const [hot, setHot] = useState<number | null>(null);
  const h = hot != null ? sorted[hot] : null;
  return (
    <figure className="viz">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Treemap of ${sorted.length} parts`}>
        {rects.map((r, k) => {
          const c = sorted[k]!;
          const color = CATS[groups.indexOf(c.group) % CATS.length];
          const big = r.w > 70 && r.h > 34;
          return (
            <a key={c.key} href={c.href} onPointerEnter={() => setHot(k)} onFocus={() => setHot(k)} onPointerLeave={() => setHot(null)}>
              <rect x={r.x + 1} y={r.y + 1} width={Math.max(0, r.w - 2)} height={Math.max(0, r.h - 2)} rx={3} fill={color} fillOpacity={hot === k ? 0.55 : 0.28} stroke={color} strokeOpacity={0.6} />
              {big && <text x={r.x + 8} y={r.y + 20} className="viz-cell-label">{c.label}</text>}
              {big && r.h > 52 && <text x={r.x + 8} y={r.y + 38} className="viz-cell-value">{format(c.value)}</text>}
              <title>{`${c.label}: ${format(c.value)} (${((c.value / total) * 100).toFixed(1)}%)`}</title>
            </a>
          );
        })}
      </svg>
      <figcaption className="viz-cap">
        {h ? <><strong>{h.label}</strong> · {format(h.value)} · {((h.value / total) * 100).toFixed(1)}% of the whole</> : <>Area is share of the whole. Colours are regions: {groups.map((g, k) => <span key={g} className="viz-key"><i style={{ background: CATS[k % CATS.length] }} />{g}</span>)}</>}
      </figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------------ scatter */

export interface Point { key: string; iso2?: string; label: string; x: number; y: number; href?: string }

/**
 * Two measures at once. `quadrants` names the four corners (top-left first,
 * clockwise) around the medians of each axis; `me` highlights one point.
 */
export function Scatter({
  points, xLabel, yLabel, xFormat, yFormat, logX, logY, quadrants, me, height = 380,
}: {
  points: Point[]; xLabel: string; yLabel: string; xFormat: (v: number) => string; yFormat: (v: number) => string;
  logX?: boolean; logY?: boolean; quadrants?: [string, string, string, string]; me?: string | null; height?: number;
}) {
  const W = 1000, H = (height / 380) * 560, L = 70, R = 20, T = 20, B = 50;
  const ok = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && (!logX || p.x > 0) && (!logY || p.y > 0));
  const tx = (v: number) => (logX ? Math.log10(v) : v);
  const ty = (v: number) => (logY ? Math.log10(v) : v);
  const q = (a: number[], f: number) => { const s = [...a].sort((m, n) => m - n); return s[Math.min(s.length - 1, Math.max(0, Math.floor(f * (s.length - 1))))]!; };
  // trim the far 2% so one extreme does not flatten everyone else; they sit on the edge
  const xs = ok.map((p) => tx(p.x)), ys = ok.map((p) => ty(p.y));
  const [x0, x1] = [q(xs, 0.02), q(xs, 0.98)];
  const [y0, y1] = [q(ys, 0.02), q(ys, 0.98)];
  const sx = (v: number) => L + ((Math.min(x1, Math.max(x0, tx(v))) - x0) / (x1 - x0 || 1)) * (W - L - R);
  const sy = (v: number) => H - B - ((Math.min(y1, Math.max(y0, ty(v))) - y0) / (y1 - y0 || 1)) * (H - T - B);
  const mx = q(ok.map((p) => p.x), 0.5), my = q(ok.map((p) => p.y), 0.5);
  const [hot, setHot] = useState<Point | null>(null);
  const ticks = (a: number, b: number, log?: boolean) => Array.from({ length: 5 }, (_, k) => a + ((b - a) * k) / 4).map((v) => (log ? 10 ** v : v));
  const mine = ok.find((p) => p.key === me);
  return (
    <figure className="viz">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${ok.length} countries by ${xLabel} and ${yLabel}`}>
        {ticks(x0, x1, logX).map((v) => <g key={`x${v}`}><line x1={sx(v)} x2={sx(v)} y1={T} y2={H - B} className="viz-grid" /><text x={sx(v)} y={H - B + 18} className="viz-tick">{xFormat(v)}</text></g>)}
        {ticks(y0, y1, logY).map((v) => <g key={`y${v}`}><line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} className="viz-grid" /><text x={L - 8} y={sy(v) + 4} className="viz-tick" textAnchor="end">{yFormat(v)}</text></g>)}
        <line x1={sx(mx)} x2={sx(mx)} y1={T} y2={H - B} className="viz-median" />
        <line x1={L} x2={W - R} y1={sy(my)} y2={sy(my)} className="viz-median" />
        {quadrants && (
          <>
            <text x={L + 8} y={T + 16} className="viz-quad">{quadrants[0]}</text>
            <text x={W - R - 8} y={T + 16} className="viz-quad" textAnchor="end">{quadrants[1]}</text>
            <text x={W - R - 8} y={H - B - 10} className="viz-quad" textAnchor="end">{quadrants[2]}</text>
            <text x={L + 8} y={H - B - 10} className="viz-quad">{quadrants[3]}</text>
          </>
        )}
        {ok.map((p) => (
          <a key={p.key} href={p.href} onPointerEnter={() => setHot(p)} onFocus={() => setHot(p)} onPointerLeave={() => setHot(null)}>
            <circle cx={sx(p.x)} cy={sy(p.y)} r={p.key === me ? 7 : 4.5} className={p.key === me ? "viz-dot is-me" : "viz-dot"}>
              <title>{`${p.label}: ${xLabel} ${xFormat(p.x)}, ${yLabel} ${yFormat(p.y)}`}</title>
            </circle>
          </a>
        ))}
        {mine && <text x={sx(mine.x) + 10} y={sy(mine.y) - 8} className="viz-me-label">{mine.label}</text>}
        <text x={(L + W - R) / 2} y={H - 6} className="viz-axis">{xLabel}{logX ? " (log scale)" : ""}</text>
        <text x={14} y={(T + H - B) / 2} className="viz-axis" transform={`rotate(-90 14 ${(T + H - B) / 2})`}>{yLabel}{logY ? " (log)" : ""}</text>
      </svg>
      <figcaption className="viz-cap">
        {hot ? <><span aria-hidden="true">{hot.iso2 ? flag(hot.iso2) : ""}</span> <strong>{hot.label}</strong> · {xLabel} {xFormat(hot.x)} · {yLabel} {yFormat(hot.y)}</> : <>The dashed lines are the world's middle on each measure. {ok.length} countries; point at one for its figures.</>}
      </figcaption>
    </figure>
  );
}

/* ----------------------------------------------------------------- value map */

/** One measure for every country, on the map: darker to brighter by rank (so a few giants cannot wash out the rest). */
export function ValueMap({ values, format, label, hrefOf }: { values: Map<string, number>; format: (v: number) => string; label: string; hrefOf?: (iso: string) => string }) {
  const ranked = useMemo(() => [...values.entries()].filter(([, v]) => Number.isFinite(v)).sort((a, b) => a[1] - b[1]), [values]);
  const pos = useMemo(() => new Map(ranked.map(([iso], k) => [iso, ranked.length > 1 ? k / (ranked.length - 1) : 1])), [ranked]);
  const [hot, setHot] = useState<string | null>(null);
  return (
    <figure className="viz wmap">
      <svg viewBox="0 18 1000 425" role="img" aria-label={`World map of ${label}`}>
        {Object.entries(WORLD).map(([iso, d]) => {
          const p = pos.get(iso);
          return (
            <a key={iso} href={hrefOf?.(iso)} onPointerEnter={() => setHot(iso)} onFocus={() => setHot(iso)} onPointerLeave={() => setHot(null)}>
              <path d={d} className="viz-region" style={p == null ? undefined : { fill: "#E1B363", fillOpacity: 0.12 + 0.88 * p }} />
            </a>
          );
        })}
      </svg>
      <figcaption className="viz-cap">
        {hot ? (
          <><span aria-hidden="true">{flag(hot)}</span> <strong>{hot}</strong> · {values.has(hot) ? `${format(values.get(hot)!)} · #${ranked.length - ranked.findIndex(([i]) => i === hot)} of ${ranked.length}` : "not reported"}</>
        ) : (
          <>{label}. Brighter is higher, by rank among the {ranked.length} countries reporting; grey is not reported.</>
        )}
      </figcaption>
    </figure>
  );
}
