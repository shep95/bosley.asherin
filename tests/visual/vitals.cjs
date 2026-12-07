/**
 * Core Web Vitals on a low-end phone: the production build, a 390 px screen,
 * the CPU slowed four times and a 3G network (1.6 Mbps down, 750 kbps up,
 * 150 ms round trip). Reports largest contentful paint, layout shift and the
 * main-thread time blocked while loading, per page. Fixture answers for the
 * desk, so the numbers are the site's own, not the sources'.
 *
 *   npm run build && node tests/visual/vitals.cjs
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const fx = require("./fixtures.cjs");

const ROOT = path.resolve(__dirname, "../../.vercel/output/static");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json" };
const answer = (u) => { const s = u.searchParams.get("src"); if (s === "news") return fx.news("x"); if (s === "pulse") return fx.pulse(); if (s === "stories") return fx.stories(); if (s === "outlets") return fx.outlets("x"); if (s === "living") return fx.living(); return fx.FEEDS[s] ?? null; };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/feed") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ ok: true, at: new Date().toISOString(), data: answer(u) })); }
  if (u.pathname === "/api/hit") { res.statusCode = 204; return res.end(); }
  let f = path.join(ROOT, decodeURIComponent(u.pathname));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html"); else if (!path.extname(f)) f += "/index.html";
  if (!fs.existsSync(f)) { res.statusCode = 404; f = path.join(ROOT, "404.html"); }
  res.setHeader("content-type", TYPES[path.extname(f)] || "application/octet-stream");
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(4333, "127.0.0.1", r));
  const local = "/opt/pw-browsers/chromium";
  const browser = await chromium.launch(fs.existsSync(local) ? { executablePath: local } : {});
  const rows = [];
  for (const p of process.argv.slice(2).length ? process.argv.slice(2) : ["/", "/global", "/global/news", "/global/crypto", "/global/countries", "/about"]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      try { localStorage.setItem("bosley:toured", "1"); } catch {}
      window.__v = { lcp: 0, cls: 0, tbt: 0 };
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__v.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.tbt += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true });
    });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    const t0 = Date.now();
    await page.goto(`http://127.0.0.1:4333${p}`, { waitUntil: "load", timeout: 90000 });
    await page.waitForTimeout(6000);
    const v = await page.evaluate(() => window.__v);
    const bytes = await page.evaluate(() => performance.getEntriesByType("resource").reduce((s, r) => s + (r.transferSize || 0), 0) + (performance.getEntriesByType("navigation")[0]?.transferSize || 0));
    rows.push({ page: p, lcp: Math.round(v.lcp), cls: +v.cls.toFixed(3), tbt: Math.round(v.tbt), kb: Math.round(bytes / 1024), load: Date.now() - t0 });
    await ctx.close();
  }
  console.table(rows);
  await browser.close();
  server.close();
})();
