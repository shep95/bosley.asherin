import { useSyncExternalStore } from "react";

/**
 * An optional, quiet tone for a market's opening bell and for alerts. Off
 * until the reader turns it on; the choice is kept in this browser. Made by
 * the browser's own audio (a soft sine, a quarter second), no file loaded.
 */
const KEY = "bosley:sound";
const listeners = new Set<() => void>();
const isOn = () => { try { return localStorage.getItem(KEY) === "on"; } catch { return false; } };
let ctx: AudioContext | null = null;

export function useSound() {
  const on = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), isOn, () => false);
  const toggle = () => {
    try { localStorage.setItem(KEY, on ? "off" : "on"); } catch { /* private mode */ }
    listeners.forEach((l) => l());
    if (!on) chime(660);
  };
  return { on, toggle };
}

export function chime(freq = 880) {
  if (!isOn()) return;
  try {
    ctx ??= new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.06, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.3);
  } catch {
    /* no audio here */
  }
}
