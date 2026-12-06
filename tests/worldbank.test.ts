import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetWbCache, wbIndicator } from "../src/desk/server/feed-sources";

const series = (n: number) => new Map(Array.from({ length: n }, (_, i) => [`C${i}`, { v: i, y: "2025" }]));

describe("world bank series are never silently empty", () => {
  beforeEach(() => {
    resetWbCache();
    vi.useRealTimers();
  });

  it("retries a failed read once and keeps the good answer", async () => {
    const fetchSeries = vi.fn().mockRejectedValueOnce(new Error("api.worldbank.org 503")).mockResolvedValueOnce(series(3));
    const map = await wbIndicator("TEST.A", fetchSeries);
    expect(map.size).toBe(3);
    expect(fetchSeries).toHaveBeenCalledTimes(2);
  });

  it("throws when both reads fail and there is nothing cached, instead of returning an empty column", async () => {
    const fetchSeries = vi.fn().mockRejectedValue(new Error("api.worldbank.org came back empty"));
    await expect(wbIndicator("TEST.B", fetchSeries)).rejects.toThrow(/empty/);
  });

  it("serves the last good series when a later read fails", async () => {
    await wbIndicator("TEST.C", async () => series(5));
    vi.useFakeTimers({ now: Date.now() + 2 * 86_400_000 });
    const failing = vi.fn().mockRejectedValue(new Error("api.worldbank.org 500"));
    const read = wbIndicator("TEST.C", failing);
    await vi.advanceTimersByTimeAsync(1000);
    expect((await read).size).toBe(5);
    expect(failing).toHaveBeenCalledTimes(2);
  });

  it("reads a fresh series from cache without asking again", async () => {
    await wbIndicator("TEST.D", async () => series(2));
    const again = vi.fn();
    expect((await wbIndicator("TEST.D", again)).size).toBe(2);
    expect(again).not.toHaveBeenCalled();
  });
});
