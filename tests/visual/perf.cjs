/**
 * How heavy is each page for a reader? Served from the production build
 * with fixtures, on a phone-sized screen with the CPU slowed four times
 * (a mid-range phone): script blocking time, frames per second while idle
 * and while scrolling, bytes shipped, and how many elements are on the page.
 *
 *   npm run build && node tests/visual/perf.cjs
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const fx = require("./fixtures.cjs");

const ROOT = path.resolve(__dirname, "../../.vercel/output/static");
const PORT = 4331;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split("?")[0]);
  let f = path.join(ROOT, p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  else if (!path.extname(f)) f += "/index.html";
  if (!fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
  res.setHeader("content-type", TYPES[path.extname(f)] || "application/octet-stream");
  fs.createReadStream(f).pipe(res);
});
const answer = (u) => {
  const s = u.searchParams.get("src");
  const map = { news: () => fx.news("x"), outlets: () => fx.outlets("x"), counter: fx.counter, streams: fx.streams, chart: () => fx.chart(u.searchParams.get("kind")), living: fx.living, pulse: fx.pulse, dayrecord: fx.dayrecord };
  return map[s] ? map[s]() : fx.FEEDS[s];
};

(async () => {
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
  const local = "/opt/pw-browsers/chromium";
  const browser = await chromium.launch(fs.existsSync(local) ? { executablePath: local } : {});
  const rows = [];
  for (const p of (process.argv[2]?.split(",") ?? ["/", "/global", "/global/charts?country=JP", "/global/news?country=US", "/global/live", "/about"])) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    let bytes = 0, js = 0;
    page.on("response", async (r) => { try { const b = (await r.body()).length; bytes += b; if (/\.js(\?|$)/.test(r.url())) js += b; } catch { /* aborted */ } });
    await page.route("**/api/thumb?**", (r) => r.fulfill({ status: 200, contentType: "image/jpeg", body: Buffer.alloc(2000) }));
    await page.route("**/api/feed?**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, at: new Date().toISOString(), data: answer(new URL(r.request().url())) }) }));
    await page.routeWebSocket("wss://ws-feed.exchange.coinbase.com/", (ws) => {
      let ids = [];
      ws.onMessage((m) => { try { ids = JSON.parse(m).product_ids; } catch { /* */ } });
      const id = setInterval(() => { for (const pid of ids) ws.send(JSON.stringify({ type: "ticker", product_id: pid, price: String(100 + Math.random()), open_24h: "100", best_bid: "99", best_ask: "101", time: new Date().toISOString() })); }, 250);
      id.unref(); ws.onClose(() => clearInterval(id));
    });
    await page.addInitScript(() => {
      window.__long = 0; window.__lcp = 0; window.__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(`http://127.0.0.1:${PORT}${p}`, { waitUntil: "load" });
    if (process.env.PERF_CSS) await page.addStyleTag({ content: process.env.PERF_CSS }).catch(() => {});
    await page.waitForTimeout(5000);
    const fps = (ms, scroll) => page.evaluate(async ([ms, scroll]) => {
      let n = 0, worst = 0, last = performance.now();
      const end = last + ms;
      await new Promise((done) => { const tick = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (scroll) window.scrollBy(0, 14); t < end ? requestAnimationFrame(tick) : done(); }; requestAnimationFrame(tick); });
      return { fps: Math.round((n / ms) * 1000), worst: Math.round(worst) };
    }, [ms, scroll]);
    const idle = await fps(3000, false);
    const scroll = await fps(3000, true);
    const m = await page.evaluate(() => ({ long: Math.round(window.__long), lcp: Math.round(window.__lcp), cls: Number(window.__cls.toFixed(3)), nodes: document.getElementsByTagName("*").length }));
    rows.push({ page: p, "LCP ms": m.lcp, "blocked ms": m.long, CLS: m.cls, "idle fps": idle.fps, "scroll fps": scroll.fps, "worst frame ms": scroll.worst, elements: m.nodes, "JS kB": Math.round(js / 1024), "all kB": Math.round(bytes / 1024) });
    await ctx.close();
  }
  console.table(rows);
  await browser.close(); server.close(); process.exit(0);
})();
