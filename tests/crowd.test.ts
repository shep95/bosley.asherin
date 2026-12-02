import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../src/pages/api/feed";
import { WIRES } from "../src/desk/server/feed-sources";

const RSS = `<?xml version="1.0"?><rss><channel>${Array.from({ length: 12 }, (_, i) => `<item><title>Story ${i} about Japan</title><link>https://example.org/${Math.random()}</link><pubDate>${new Date().toUTCString()}</pubDate></item>`).join("")}</channel></rss>`;
const ask = (qs: string) => GET({ url: new URL(`https://bosley.asherin.com/api/feed?${qs}`) } as Parameters<typeof GET>[0]) as Promise<Response>;

afterEach(() => vi.unstubAllGlobals());

describe("a crowd costs one upstream read", () => {
  it("ten thousand readers at the same instant cause one request to each publisher, and every reader is answered", async () => {
    let upstream = 0;
    vi.stubGlobal("fetch", async () => {
      upstream++;
      await new Promise((r) => setTimeout(r, 30)); // a publisher that takes a moment
      return new Response(RSS, { status: 200 });
    });
    const answers = await Promise.all(Array.from({ length: 10_000 }, () => ask("src=news&wire=world")));
    expect(answers.every((r) => r.status === 200)).toBe(true);
    const publishers = WIRES.world!.length; // every newsroom on the world wire, once each
    expect(upstream).toBe(publishers);
    // a second wave inside the window reaches no publisher at all
    await Promise.all(Array.from({ length: 10_000 }, () => ask("src=news&wire=world")));
    expect(upstream).toBe(publishers);
  });

  it("tells the cdn to keep reader-facing answers, and never the upkeep ones", async () => {
    vi.stubGlobal("fetch", async () => new Response(RSS, { status: 200 }));
    const shared = await ask("src=news&wire=world");
    expect(shared.headers.get("vercel-cdn-cache-control")).toMatch(/max-age=120, stale-while-revalidate=/);
    expect(shared.headers.get("cache-control")).toMatch(/^public/);
    const bad = await ask("src=nothing");
    expect(bad.status).toBe(400);
    expect(bad.headers.get("vercel-cdn-cache-control")).toBeNull();
    expect(bad.headers.get("cache-control")).toBe("no-store");
  });

  it("keeps serving the last good answer when a publisher goes down", async () => {
    vi.stubGlobal("fetch", async () => new Response(RSS, { status: 200 }));
    const good = await (await ask("src=outlets&country=JP")).json();
    expect(good.data.items.length).toBeGreaterThan(0);
    vi.useFakeTimers({ now: Date.now() + 10 * 60_000 }); // past every window
    vi.stubGlobal("fetch", async () => { throw new Error("down"); });
    const later = await ask("src=outlets&country=JP");
    vi.useRealTimers();
    expect(later.status).toBe(200);
    expect((await later.json()).data.items.length).toBeGreaterThan(0);
  });
});
