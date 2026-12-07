import { useEffect, useState } from "react";

/**
 * Three steps, once, on a first visit to the desk: the pulse, pinning a
 * country, and the search key. Remembered in this browser; "skip" ends it.
 * Each step points at the real thing on the page, so the tour is the desk.
 */
const KEY = "bosley:toured";
const STEPS = [
  { sel: ".brief-line, .pulse-row", title: "This is the pulse", body: "What the world's newsrooms are talking about right now, as a sixty-second briefing. It can read itself to you." },
  { sel: ".wmap, .pin-btn", title: "Pin a country", body: "Open any country from the map, then “add to my desk”: its market and news follow you here. Kept in this browser only." },
  { sel: ".search-open", title: "Press / to find anything", body: "Every country, desk, outlet and headline from one box. ⌘K works too." },
];

export function Tour() {
  const [step, setStep] = useState<number | null>(null);
  const [box, setBox] = useState<DOMRect | null>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem(KEY)) return;
    } catch {
      return;
    }
    const id = window.setTimeout(() => setStep(0), 2500);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => {
    if (step == null) return;
    const el = document.querySelector<HTMLElement>(STEPS[step]!.sel);
    if (!el) return setBox(null);
    el.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    const id = window.setTimeout(() => setBox(el.getBoundingClientRect()), 350);
    return () => window.clearTimeout(id);
  }, [step]);
  if (step == null) return null;
  const end = () => {
    try { localStorage.setItem(KEY, "1"); } catch { /* private mode */ }
    setStep(null);
  };
  const s = STEPS[step]!;
  const top = box ? Math.min(window.innerHeight - 180, box.bottom + 12) : window.innerHeight / 2 - 80;
  const left = box ? Math.max(12, Math.min(window.innerWidth - 332, box.left)) : window.innerWidth / 2 - 160;
  return (
    <>
      {box && <div className="tour-ring" aria-hidden="true" style={{ top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12 }} />}
      <div className="tour-card" role="dialog" aria-label={`Tour, step ${step + 1} of ${STEPS.length}`} style={{ top, left }}>
        <p className="tour-step">{step + 1} of {STEPS.length}</p>
        <p className="tour-title">{s.title}</p>
        <p className="tour-body">{s.body}</p>
        <p className="tour-actions">
          <button type="button" onClick={end}>skip</button>
          <button type="button" className="is-next" onClick={() => (step + 1 < STEPS.length ? setStep(step + 1) : end())}>{step + 1 < STEPS.length ? "next" : "done"}</button>
        </p>
      </div>
    </>
  );
}
