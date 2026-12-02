/**
 * Where a chart jumped or dumped, by a stated rule rather than by eye:
 * a day is marked when its close-to-close move is at least `z` times the
 * typical daily move of the `window` trading days before it (their standard
 * deviation), and at least `floor` in size. Each marked day also says where
 * the move happened: at the open (the gap from the previous close to the
 * open) or during the session (open to close).
 */
export interface Bar {
  /** the trading day, yyyy-mm-dd */
  t: string;
  o: number | null;
  c: number;
}

export interface Move {
  t: string;
  /** close-to-close change, as a fraction (0.021 = +2.1%) */
  pct: number;
  /** how many typical daily moves this one was */
  sigmas: number;
  /** the part of the move made before trading began, and after */
  gap: number | null;
  session: number | null;
  when: "at the open" | "during the session" | "over the day";
  close: number;
  prev: number;
}

export function findMoves(bars: Bar[], { window = 30, z = 2, floor = 0.004, max = 12 } = {}): Move[] {
  const out: Move[] = [];
  const rets: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const prev = bars[i - 1]!.c;
    const b = bars[i]!;
    if (!(prev > 0) || !(b.c > 0)) continue;
    const r = b.c / prev - 1;
    const past = rets.slice(-window);
    if (past.length >= Math.min(window, 15)) {
      const mean = past.reduce((s, x) => s + x, 0) / past.length;
      const sd = Math.sqrt(past.reduce((s, x) => s + (x - mean) ** 2, 0) / past.length);
      if (sd > 0 && Math.abs(r) >= z * sd && Math.abs(r) >= floor) {
        const gap = b.o != null && b.o > 0 ? b.o / prev - 1 : null;
        const session = b.o != null && b.o > 0 ? b.c / b.o - 1 : null;
        const when = gap == null || session == null ? "over the day" : Math.abs(gap) > Math.abs(session) ? "at the open" : "during the session";
        out.push({ t: b.t, pct: r, sigmas: Math.abs(r) / sd, gap, session, when, close: b.c, prev });
      }
    }
    rets.push(r);
  }
  // when a chart has many, keep the most unusual, in date order
  return out
    .sort((a, b) => b.sigmas - a.sigmas)
    .slice(0, max)
    .sort((a, b) => a.t.localeCompare(b.t));
}
