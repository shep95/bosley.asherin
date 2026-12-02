import { describe, expect, it } from "vitest";
import { findMoves, type Bar } from "../src/desk/moves";

const calm = (n: number, start = 100): Bar[] => {
  const out: Bar[] = [];
  let c = start;
  for (let i = 0; i < n; i++) {
    const o = c;
    c = c * (1 + (i % 2 ? 0.002 : -0.002));
    out.push({ t: `2026-01-${String(i + 1).padStart(2, "0")}`, o, c });
  }
  return out;
};

describe("marking jumps and dumps", () => {
  it("marks nothing on a calm chart", () => {
    expect(findMoves(calm(60))).toEqual([]);
  });
  it("marks a dump that happened at the open, with its exact size", () => {
    const bars = calm(40);
    const prev = bars.at(-1)!.c;
    bars.push({ t: "2026-03-01", o: prev * 0.96, c: prev * 0.955 });
    const [m] = findMoves(bars);
    expect(m!.t).toBe("2026-03-01");
    expect(m!.pct).toBeCloseTo(-0.045, 5);
    expect(m!.when).toBe("at the open");
    expect(m!.sigmas).toBeGreaterThan(10);
  });
  it("marks a jump made during the session", () => {
    const bars = calm(40);
    const prev = bars.at(-1)!.c;
    bars.push({ t: "2026-03-01", o: prev * 1.001, c: prev * 1.03 });
    expect(findMoves(bars)[0]!.when).toBe("during the session");
  });
  it("says 'over the day' when the source gives no opening price", () => {
    const bars = calm(40).map((b) => ({ ...b, o: null }));
    bars.push({ t: "2026-03-01", o: null, c: bars.at(-1)!.c * 1.05 });
    expect(findMoves(bars)[0]!.when).toBe("over the day");
  });
});
