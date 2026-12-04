import { useMemo, useState } from "react";
import { useFeed } from "./api";
import { countryByIso } from "./catalog";
import { flag } from "./format";
import { Panel } from "./kit";
import { WORLD } from "./worldmap";

interface PulseData { countries: { iso2: string; count: number; top: { title: string; source: string }[] }[]; outlets: number }

const nameOf = (iso: string) => countryByIso.get(iso)?.name ?? iso;
const SHAPES = Object.entries(WORLD);

/**
 * The world as the way in: every country is a link to its file, and the ones
 * the world's newsrooms are naming right now glow brighter. Small island
 * states are too small to draw at this scale; search reaches them.
 */
export default function WorldMap() {
  const feed = useFeed<PulseData>("pulse");
  const [at, setAt] = useState<string | null>(null);
  const counts = useMemo(() => new Map((feed.data?.data.countries ?? []).map((c) => [c.iso2, c])), [feed.data]);
  const max = Math.max(1, ...[...counts.values()].map((c) => c.count));
  const hot = at ? counts.get(at) : null;
  return (
    <Panel i={1} title={<>The world, <em className="italic">one tap away</em></>} sub="Pick any country for its file: figures, markets and its own press. Brighter means more headlines name it right now.">
      <div className="wmap">
        <svg viewBox="0 18 1000 425" role="group" aria-label="world map; each country opens its file">
          {SHAPES.map(([iso, d]) => {
            const n = counts.get(iso)?.count ?? 0;
            return (
              <a key={iso} href={`/global/country?c=${iso}`} aria-label={`${nameOf(iso)}${n ? `, ${n} headlines` : ""}`} onPointerEnter={() => setAt(iso)} onFocus={() => setAt(iso)} onPointerLeave={() => setAt((v) => (v === iso ? null : v))}>
                <path d={d} className={n ? "wmap-hot" : undefined} fillOpacity={n ? 0.3 + 0.7 * Math.sqrt(n / max) : undefined} />
              </a>
            );
          })}
        </svg>
        <p className="wmap-tip" aria-live="polite">
          {at ? (
            <>
              <span aria-hidden="true">{flag(at)}</span> <strong>{nameOf(at)}</strong>
              {hot ? <> · {hot.count} headlines now{hot.top[0] ? <> · “{hot.top[0].title}” <span className="opacity-70">({hot.top[0].source})</span></> : null}</> : " · open its file"}
            </>
          ) : (
            (window.matchMedia("(hover: hover)").matches ? "Hover or tab to a country; press to open it." : "Tap a country to open its file.")
          )}
        </p>
      </div>
    </Panel>
  );
}
