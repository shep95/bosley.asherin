import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useFeed } from "./api";
import { countryByIso } from "./catalog";
import { flag } from "./format";
import { ownCountry } from "./home";
import { Panel } from "./kit";
import { WORLD } from "./worldmap";

interface PulseData { countries: { iso2: string; count: number; top: { title: string; source: string }[] }[]; outlets: number }

const nameOf = (iso: string) => countryByIso.get(iso)?.name ?? iso;
const SHAPES = Object.entries(WORLD);

type Box = { x: number; y: number; w: number; h: number };
const HOME: Box = { x: 0, y: 18, w: 1000, h: 425 };
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* the map is drawn at build time in the Natural Earth projection (scripts/make-map.mjs,
   fitted to 4..996 × 4..496); the same projection here places the sun's day/night line */
function neRaw(lambda: number, phi: number): [number, number] {
  const p2 = phi * phi, p4 = p2 * p2;
  return [
    lambda * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4))),
    phi * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4))),
  ];
}
const XMAX = neRaw(Math.PI, 0)[0];
const YMAX = neRaw(0, Math.PI / 2)[1];
const K = Math.min(992 / (2 * XMAX), 492 / (2 * YMAX));
const project = (lon: number, lat: number): [number, number] => {
  const [x, y] = neRaw((lon * Math.PI) / 180, (lat * Math.PI) / 180);
  return [500 + K * x, 250 - K * y];
};

/** The night side of the earth now, as a path on this map. */
export function nightPath(now: Date): string {
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const day = (now.getTime() - start) / 86_400_000;
  const decl = 23.44 * Math.sin(((2 * Math.PI) / 365) * (day - 81)); // the sun's latitude
  const hours = now.getUTCHours() + now.getUTCMinutes() / 60;
  const sunLon = -15 * (hours - 12); // where it is noon
  const d = (decl * Math.PI) / 180;
  const pts: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += 2) {
    const h = ((lon - sunLon) * Math.PI) / 180;
    const lat = (Math.atan(-Math.cos(h) / Math.tan(d || 1e-6)) * 180) / Math.PI;
    pts.push(project(lon, lat));
  }
  // close along the pole that is in darkness
  const pole = decl > 0 ? -90 : 90;
  for (let lon = 180; lon >= -180; lon -= 10) pts.push(project(lon, pole));
  return `M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}Z`;
}

/**
 * The world as the way in: every country is a link to its file, and the ones
 * the world's newsrooms are naming right now glow brighter. It zooms (buttons,
 * pinch, drag), glides to a country before opening it, shades the night side
 * of the earth as it is this minute, and faintly outlines the reader's own
 * country (from the device's time zone; nothing is stored or sent).
 */
export default function WorldMap() {
  const feed = useFeed<PulseData>("pulse");
  const [at, setAt] = useState<string | null>(null);
  const [box, setBox] = useState<Box>(HOME);
  const [night, setNight] = useState(() => nightPath(new Date()));
  const svg = useRef<SVGSVGElement>(null);
  const home = useMemo(ownCountry, []);
  const counts = useMemo(() => new Map((feed.data?.data.countries ?? []).map((c) => [c.iso2, c])), [feed.data]);
  const max = Math.max(1, ...[...counts.values()].map((c) => c.count));
  const hot = at ? counts.get(at) : null;
  const zoomed = box.w < HOME.w - 1;

  useEffect(() => {
    const id = window.setInterval(() => setNight(nightPath(new Date())), 5 * 60_000);
    return () => window.clearInterval(id);
  }, []);

  const clamp = (b: Box): Box => {
    const w = Math.min(HOME.w, Math.max(80, b.w));
    const h = (w / HOME.w) * HOME.h;
    return { w, h, x: Math.min(HOME.x + HOME.w - w, Math.max(HOME.x, b.x)), y: Math.min(HOME.y + HOME.h - h, Math.max(HOME.y, b.y)) };
  };
  const zoom = (f: number, cx = box.x + box.w / 2, cy = box.y + box.h / 2) =>
    setBox((b) => clamp({ x: cx - (cx - b.x) / f, y: cy - (cy - b.y) / f, w: b.w / f, h: b.h / f }));

  /** glide the view to `to` over `ms`, then call `done` */
  const glide = (to: Box, ms: number, done?: () => void) => {
    if (reduced()) return done ? done() : setBox(to);
    const from = box;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - (1 - k) ** 3;
      setBox({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e, h: from.h + (to.h - from.h) * e });
      if (k < 1) requestAnimationFrame(step);
      else done?.();
    };
    requestAnimationFrame(step);
  };

  const open = (iso: string) => (e: React.MouseEvent<Element>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    const path = e.currentTarget.querySelector("path");
    if (!path || reduced()) return;
    e.preventDefault();
    const bb = path.getBBox();
    const w = Math.max(bb.width, (bb.height * HOME.w) / HOME.h) * 1.8;
    glide(clamp({ x: bb.x + bb.width / 2 - w / 2, y: bb.y + bb.height / 2 - (w * HOME.h) / HOME.w / 2, w, h: (w * HOME.h) / HOME.w }), 500, () => {
      window.location.assign(`/global/country?c=${iso}`);
    });
  };

  // pinch with two fingers, drag with one (only once zoomed in, so the page still scrolls)
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const last = useRef<{ d: number; cx: number; cy: number } | null>(null);
  const toSvg = (x: number, y: number) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: box.x + ((x - r.left) / r.width) * box.w, y: box.y + ((y - r.top) / r.height) * box.h };
  };
  const onDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onMove = (e: React.PointerEvent) => {
    const p = pointers.current;
    if (!p.has(e.pointerId)) return;
    const prev = p.get(e.pointerId)!;
    p.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (p.size === 2) {
      const [a, b] = [...p.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const c = toSvg((a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
      if (last.current) zoom(d / last.current.d, c.x, c.y);
      last.current = { d, cx: c.x, cy: c.y };
    } else if (p.size === 1 && zoomed) {
      const r = svg.current!.getBoundingClientRect();
      const dx = ((e.clientX - prev.x) / r.width) * box.w;
      const dy = ((e.clientY - prev.y) / r.height) * box.h;
      setBox((b) => clamp({ ...b, x: b.x - dx, y: b.y - dy }));
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) last.current = null;
  };

  return (
    <Panel
      i={1}
      title={<>The world, <em className="italic">one tap away</em></>}
      sub="Pick any country for its file: figures, markets and its own press. Brighter means more headlines name it right now; the shade is tonight's side of the earth."
      actions={
        <span className="wmap-zoom" role="group" aria-label="zoom the map">
          <button type="button" onClick={() => zoom(1.6)} aria-label="zoom in"><Plus size={14} /></button>
          <button type="button" onClick={() => zoom(1 / 1.6)} aria-label="zoom out" disabled={!zoomed}><Minus size={14} /></button>
          <button type="button" onClick={() => glide(HOME, 350)} aria-label="whole world" disabled={!zoomed}><RotateCcw size={13} /></button>
        </span>
      }
    >
      <div className="wmap">
        <svg
          ref={svg}
          viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
          role="group"
          aria-label="world map; each country opens its file"
          className={zoomed ? "is-zoomed" : undefined}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {SHAPES.map(([iso, d]) => {
            const n = counts.get(iso)?.count ?? 0;
            return (
              <a key={iso} href={`/global/country?c=${iso}`} onClick={open(iso)} aria-label={`${nameOf(iso)}${n ? `, ${n} headlines` : ""}${iso === home ? ", your country" : ""}`} onPointerEnter={() => setAt(iso)} onFocus={() => setAt(iso)} onPointerLeave={() => setAt((v) => (v === iso ? null : v))}>
                <path d={d} className={[n ? "wmap-hot" : "", iso === home ? "wmap-home" : ""].join(" ").trim() || undefined} fillOpacity={n ? 0.3 + 0.7 * Math.sqrt(n / max) : undefined} />
              </a>
            );
          })}
          <path d={night} className="wmap-night" aria-hidden="true" />
        </svg>
        <p className="wmap-tip" aria-live="polite">
          {at ? (
            <>
              <span aria-hidden="true">{flag(at)}</span> <strong>{nameOf(at)}</strong>
              {hot ? <> · {hot.count} headlines now{hot.top[0] ? <> · “{hot.top[0].title}” <span className="opacity-70">({hot.top[0].source})</span></> : null}</> : " · open its file"}
            </>
          ) : window.matchMedia("(hover: hover)").matches ? (
            "Hover or tab to a country; press to open it."
          ) : (
            "Tap a country to open its file. Pinch to zoom."
          )}
        </p>
      </div>
    </Panel>
  );
}
