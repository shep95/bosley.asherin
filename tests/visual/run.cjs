/**
 * The visual check: serve the production build with the real headers from
 * vercel.json (so the strict CSP applies), answer /api/feed with fixtures,
 * open every page on a desktop and a phone, and fail on any console error,
 * CSP violation or script error. Screenshots land in tests/visual/out.
 *
 *   npm run build && npm run visual            every page
 *   npm run visual -- charts,m-news            only the shots whose name matches
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const fx = require("./fixtures.cjs");

const ROOT = path.resolve(__dirname, "../../.vercel/output/static");
const OUT = path.join(__dirname, "out");
const PORT = 4329;
const vercel = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../vercel.json"), "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };

/** vercel.json header blocks, applied in order like the platform does. */
function headersFor(url) {
  const out = {};
  for (const block of vercel.headers ?? []) {
    const re = new RegExp(`^${block.source.replace(/\(\.\*\)/g, "(.*)")}$`);
    if (re.test(url)) for (const h of block.headers) out[h.key] = h.value;
  }
  return out;
}

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split("?")[0]);
  let f = path.join(ROOT, p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  else if (!path.extname(f)) f += "/index.html";
  if (!fs.existsSync(f)) {
    f = path.join(ROOT, "404.html");
    res.statusCode = 404;
  }
  for (const [k, v] of Object.entries(headersFor(p))) res.setHeader(k, v);
  res.setHeader("content-type", TYPES[path.extname(f)] || "application/octet-stream");
  fs.createReadStream(f).pipe(res);
});

const answer = (u) => {
  const s = u.searchParams.get("src");
  if (s === "news") return fx.news("x");
  if (s === "outlets") return fx.outlets("x");
  if (s === "counter") return fx.counter();
  if (s === "streams") return fx.streams();
  if (s === "chart") return fx.chart(u.searchParams.get("kind"));
  if (s === "living") return fx.living();
  if (s === "pulse") return fx.pulse();
  if (s === "stories") return fx.stories();
  if (s === "owners") return { owners: {}, source: "Wikidata" };
  if (s === "travel") return fx.travel(u.searchParams.get("kind"));
  if (s === "founders") return fx.founders();
  if (s === "whales") return fx.whales();
  if (s === "infra") return fx.infra();
  if (s === "infradns") return fx.infradns();
  if (s === "infraworld") return fx.infraworld();
  if (s === "entity") return fx.entity(u);
  if (s === "gov") return u.searchParams.get("host") ? fx.govPages(u.searchParams.get("host")) : fx.govSites();
  if (s === "read") return fx.article(u.searchParams.get("u"));
  if (s === "elections") return fx.elections();
  if (s === "dayrecord") return fx.dayrecord();
  if (s === "predictions") return fx.predictions(u);
  if (s === "market") return fx.market(u);
  if (s === "quote") return fx.quote(u);
  if (s === "symbols") return fx.symbols();
  if (s === "health") return { ok: 2, total: 2, checks: [{ group: "News feeds", name: "BBC world feed", ok: true, ms: 212, note: null }, { group: "Markets", name: "Coinbase Exchange", ok: true, ms: 96, note: null }] };
  return fx.FEEDS[s];
};

const nameOf = (d) => (d.split("?")[0] || "overview") + (/(?:by|view|tab)=(\w+)/.test(d) ? `-${d.match(/(?:by|view|tab)=(\w+)/)[1]}` : "") + (/entity\?(as|q)=/.test(d) ? `-${d.match(/entity\?(as|q)=/)[1]}` : "");
const DESK = ["", "news?country=JP", "live", "elections", "charts?country=JP", "country?c=JP&vs=DE", "countries", "wealth", "living", "banks", "crypto", "technology", "travel?from=DUB", "travel?by=coaches&city=40d8f682-8646-11e6-9066-549f350fcb0c", "travel?by=cruises", "founders", "gov?country=NG", "infra?country=KE", "infra?view=world", "entity?as=13335", "entity?q=Q95", "agencies", "predictions", "trade", "trade?tab=crypto", "wallet"];
const SHOTS = [
  ["home", "/", 1440, 900, 0],
  ["home-foot", "/", 1440, 900, "end"],
  ["about", "/about", 1440, 900, 0],
  ["status", "/status", 1440, 900, 0],
  ["watch", "/watch?c=aje.0", 1440, 900, 0],
  ["watch-wall", "/watch?c=aje.0,dwen.0,nhk.0", 1440, 900, 0],
  ...DESK.map((d) => [`desk-${nameOf(d)}`, `/global${d ? `/${d}` : ""}`, 1440, 1000, 320]),
  ["m-home", "/", 390, 844, 0],
  ["m-foot", "/", 390, 844, "end"],
  ...DESK.map((d) => [`m-${nameOf(d)}`, `/global${d ? `/${d}` : ""}`, 390, 844, 420]),
];

(async () => {
  if (!fs.existsSync(ROOT)) {
    console.error("no build found: run `npm run build` first");
    process.exit(2);
  }
  const only = process.argv[2]?.split(",");
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
  const local = "/opt/pw-browsers/chromium";
  const browser = await chromium.launch(process.env.CHROME_PATH || fs.existsSync(local) ? { executablePath: process.env.CHROME_PATH || local } : {});
  let failed = 0;
  for (const [name, p, w, h, y] of SHOTS.filter((s) => !only || only.some((o) => s[0].includes(o)))) {
    // the offline worker would answer the desk's requests itself, out of reach of the fixtures below:
    // it is checked on its own (tests/visual/offline.cjs), and blocked here
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", serviceWorkers: "block" });
    // the first-visit tour is its own check below; every other shot is of a returning reader
    await ctx.addInitScript(() => { try { localStorage.setItem("bosley:toured", "1"); } catch {} });
    const page = await ctx.newPage();
    const issues = [];
    page.on("console", (m) => {
      const t = m.text();
      // the embedded player is blocked from loading its own page offline; everything else must be clean
      if ((m.type() === "error" && !/404|net::ERR/.test(t)) || /Content Security Policy|Trusted/i.test(t)) issues.push(t.slice(0, 220));
    });
    page.on("pageerror", (e) => issues.push(`script error: ${e.message.slice(0, 220)}`));
    const asked = new Map();
    await page.route("**/api/feed?**", (r) => { const u = new URL(r.request().url()).search; asked.set(u, (asked.get(u) ?? 0) + 1); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, at: new Date(Date.now() - 4000).toISOString(), data: answer(new URL(r.request().url())) }) }); });
    // broadcasters' streams are not reachable in the check: answer like a stream that is off air
    await page.route(/\.m3u8/, (r) => r.fulfill({ status: 404, body: "" }));
    // a stand-in for the exchange: a trade every 250 ms on every subscribed book
    await page.routeWebSocket("wss://ws-feed.exchange.coinbase.com/", (ws) => {
      const px = { "BTC-USD": 59716.61, "ETH-USD": 1659.6 };
      let ids = [];
      ws.onMessage((m) => { try { ids = JSON.parse(m).product_ids; } catch { /* not a subscription */ } });
      const id = setInterval(() => {
        for (const pid of ids) {
          px[pid] = (px[pid] ?? 1 + Math.random() * 50) * (1 + (Math.random() - 0.5) * 0.0012);
          ws.send(JSON.stringify({ type: "ticker", product_id: pid, price: String(px[pid]), open_24h: String(px[pid] * 1.004), high_24h: "0", low_24h: "0", volume_24h: "1", best_bid: String(px[pid] - 0.01), best_ask: String(px[pid] + 0.01), side: "buy", time: new Date().toISOString() }));
        }
      }, 250);
      id.unref();
      ws.onClose(() => clearInterval(id));
    });
    if (process.env.PERF) await page.addInitScript(() => {
      window.__long = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: "longtask", buffered: true });
    });
    await page.goto(`http://127.0.0.1:${PORT}${p}`, { waitUntil: "load", timeout: 30000 });
    await page.waitForTimeout(2200);
    // a preloaded answer must be the one the desk uses: nothing is fetched twice as the page opens
    const twice = [...asked].filter(([, n]) => n > 1).map(([u]) => u);
    if (twice.length) issues.push(`fetched twice on load: ${twice.join(" ")}`);
    await page.evaluate((y) => window.scrollTo(0, y === "end" ? document.body.scrollHeight : y), y);
    await page.waitForTimeout(2200);
    // PERF=1: how smooth is it? long main-thread tasks since load, and frame times over a 3-second scroll
    if (process.env.PERF) {
      const m = await page.evaluate(async () => {
        const settled = window.__long.length;
        const frames = [];
        let last = performance.now();
        const end = last + 3000;
        const max = document.body.scrollHeight - innerHeight;
        await new Promise((done) => {
          const step = (t) => {
            frames.push(t - last);
            last = t;
            window.scrollTo(0, (max * (1 - (end - t) / 3000)) | 0);
            t < end ? requestAnimationFrame(step) : done();
          };
          requestAnimationFrame(step);
        });
        frames.sort((a, b) => a - b);
        return { long: window.__long.slice(0, settled), scrollLong: window.__long.slice(settled), frames: frames.length, p50: frames[frames.length >> 1], p95: frames[(frames.length * 0.95) | 0], worst: frames.at(-1), dom: document.querySelectorAll("*").length };
      });
      console.log(`  perf ${name}: load long tasks [${m.long.join(", ")}] ms · scroll ${m.frames} frames, p50 ${m.p50.toFixed(1)} p95 ${m.p95.toFixed(1)} worst ${m.worst.toFixed(0)} ms, long [${m.scrollLong.join(", ")}] · ${m.dom} elements`);
    }
    // no desk may open on an empty state: a broken source shows here before a reader meets it
    const empty = await page.evaluate(() => {
      const t = document.body.innerText;
      return ["Nothing matches.", "This desk could not be drawn", "The wire is quiet for a moment"].filter((s) => t.includes(s));
    });
    if (empty.length) issues.push(`empty state on load: ${empty.join(", ")}`);
    // nothing may scroll sideways
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) issues.push(`page is ${overflow}px wider than the screen`);
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: !!process.env.FULL });
    // the tabs: from far down one desk, choosing another swaps in place, starts it at its top, and says so when offline
    // the new screens: a headline opens the reader in place, the wallets panel draws, a site lists its pages
    const extra = async (what, fn) => { try { await fn(); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, `${name}-${what}.png`) }); } catch (e) { issues.push(`${what}: ${String(e.message).slice(0, 160)}`); } };
    if (name === "desk-news" || name === "m-news") await extra("reader", async () => {
      await page.locator("main a[href^='https://'][target='_blank']").first().click();
      await page.waitForSelector("dialog.reader[open] .reader-body p", { timeout: 4000 });
      if (!page.url().includes("/global/news")) throw new Error("the headline left the desk");
    });
    if (name === "desk-crypto" || name === "m-crypto") await extra("whales", async () => {
      const h = page.getByText("Whale wallets", { exact: true });
      await h.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, 300));
      await page.waitForSelector("text=Mt. Gox theft, 2011", { timeout: 4000 });
    });
    if (name === "desk-gov" || name === "m-gov") await extra("site", async () => {
      await page.locator("button.gov-host").first().click();
      await page.getByText("/press-releases/quarterly-report", { exact: true }).waitFor({ timeout: 4000 });
    });
    if (name === "desk-infra") await extra("trace", async () => {
      await page.locator(".infra-node", { hasText: "Safaricom Limited" }).first().click();
      await page.waitForSelector(".infra-line.is-hot", { timeout: 3000 });
    });
    if (name === "desk-overview") {
      await page.evaluate(() => window.scrollTo(0, 2400));
      // the sections row: "Markets" opens its first desk, Charts, in place
      await page.click('.desk-groups a[href="/global/charts"]');
      await page.waitForTimeout(900);
      const at = await page.evaluate(() => ({ path: location.pathname, y: scrollY, h1: document.querySelector(".desk-title")?.textContent ?? "" }));
      if (at.path !== "/global/charts" || !/Every market/.test(at.h1)) issues.push(`tab did not switch: ${JSON.stringify(at)}`);
      // then a desk within the section, from the second row
      await page.click('.desk-subtabs a[href="/global/crypto"]');
      await page.waitForTimeout(900);
      const sub = await page.evaluate(() => ({ path: location.pathname, h1: document.querySelector(".desk-title")?.textContent ?? "" }));
      if (sub.path !== "/global/crypto" || !/Blockchains/.test(sub.h1)) issues.push(`desk tab did not switch: ${JSON.stringify(sub)}`);
      if (at.y > 600) issues.push(`new desk opened ${at.y}px down instead of at its top`);
      await ctx.setOffline(true);
      await page.waitForTimeout(300);
      if (!(await page.locator(".desk-offline").count())) issues.push("no offline notice");
      await ctx.setOffline(false);
    }
    console.log(issues.length ? `✗ ${name}\n    ${issues.slice(0, 4).join("\n    ")}` : `✓ ${name}`);
    if (issues.length) failed++;
    await ctx.close();
  }
  await browser.close();
  server.close();
  console.log(failed ? `\n${failed} page(s) with problems` : "\nevery page clean");
  process.exit(failed ? 1 : 0);
})();
