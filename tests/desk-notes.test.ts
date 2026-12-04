import { describe, expect, it } from "vitest";
import { BEATS, due, slotsFor } from "../src/lib/server/desk-notes";
import { cleanName } from "../src/lib/validate";

describe("the desk's writers", () => {
  it("keep the same hours for the same day, every time", () => {
    expect(slotsFor("2026-12-04")).toEqual(slotsFor("2026-12-04"));
  });
  it("write a different number of notes on different days, inside each writer's range", () => {
    const perDay = new Set<number>();
    for (let d = 1; d <= 28; d++) {
      const day = `2026-11-${String(d).padStart(2, "0")}`;
      const slots = slotsFor(day);
      perDay.add(slots.length);
      for (const b of BEATS) {
        const n = slots.filter((s) => s.beat === b.id).length;
        expect(n).toBeGreaterThanOrEqual(b.min);
        expect(n).toBeLessThanOrEqual(b.max);
      }
      expect(new Set(slots.map((s) => s.id)).size).toBe(slots.length);
    }
    expect(perDay.size).toBeGreaterThan(2);
  });
  it("only owe what has come due and is not yet written", () => {
    const now = Date.parse("2026-12-04T23:59:00Z");
    const owed = due(now, new Set());
    expect(owed.length).toBeGreaterThan(0);
    expect(owed.every((s) => s.at <= now && s.at > now - 12 * 3_600_000)).toBe(true);
    expect(due(now, new Set(owed.map((s) => s.id)))).toHaveLength(0);
  });
  it("cannot be impersonated by a visitor", () => {
    expect(cleanName("bosley desk").ok).toBe(false);
    expect(cleanName("Bosley  Desk").ok).toBe(false);
    expect(cleanName("someone").ok).toBe(true);
  });
});
