/**
 * The offline worker, on its own: serve the production build (and fixture
 * answers for /api/feed, from the server itself so the worker can reach
 * them), open the desk, then cut the network and reload. The desk must still
 * draw, from what the worker kept, under the real CSP and Trusted Types.
 *
 *   npm run build && node tests/visual/offline.cjs
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const fx = require("./fixtures.cjs");

const ROOT = path.resolve(__dirname, "../../.vercel/output/static");
const vercel = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../vercel.json"), "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const headersFor = (url) => {
  const out = {};
  for (const b of vercel.headers ?? []) if (new RegExp(`^${b.source.replace(/\(\.\*\)/g, "(.*)")}$`).test(url)) for (const h of b.headers) out[h.key] = h.value;
  return out;
};
const answer = (u) => {
  const s = u.searchParams.get("src");
  if (s === "news") return fx.news("x");
  if (s === "pulse") return fx.pulse();
  if (s === "stories") return fx.stories();
  return fx.FEEDS[s] ?? null;
};
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/feed") {
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify({ ok: true, at: new Date().toISOString(), data: answer(u) }));
  }
  if (u.pathname === "/api/hit") { res.statusCode = 204; return res.end(); }
  let f = path.join(ROOT, decodeURIComponent(u.pathname));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  else if (!path.extname(f)) f += "/index.html";
  if (!fs.existsSync(f)) { res.statusCode = 404; f = path.join(ROOT, "404.html"); }
  for (const [k, v] of Object.entries(headersFor(u.pathname))) res.setHeader(k, v);
  res.setHeader("content-type", TYPES[path.extname(f)] || "application/octet-stream");
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(4331, "127.0.0.1", r));
  const local = "/opt/pw-browsers/chromium";
  const browser = await chromium.launch(fs.existsSync(local) ? { executablePath: local } : {});
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("bosley:toured", "1"); } catch {} });
  const page = await ctx.newPage();
  const issues = [];
  page.on("console", (m) => { const t = m.text(); if (/Trusted|Content Security Policy/i.test(t)) issues.push(t.slice(0, 200)); });
  page.on("pageerror", (e) => issues.push(`script error: ${e.message.slice(0, 200)}`));
  await page.goto("http://127.0.0.1:4331/global", { waitUntil: "load" });
  const active = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return r.active?.scriptURL ?? null; });
  if (!active?.endsWith("/offline-sw.js")) issues.push(`worker not active: ${active}`);
  // a second load runs under the worker, which keeps the page and its answers
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(2500);
  await ctx.setOffline(true);
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(2500);
  const seen = await page.evaluate(() => ({ title: document.querySelector(".desk-title")?.textContent ?? "", brief: document.body.innerText.includes("sixty seconds"), offline: !!document.querySelector(".desk-offline") }));
  if (!/The world/.test(seen.title)) issues.push(`desk did not draw offline: ${JSON.stringify(seen)}`);
  if (!seen.offline) issues.push("no offline notice");
  await page.screenshot({ path: path.join(__dirname, "out", "offline.png") });
  console.log(issues.length ? `✗ offline\n    ${issues.join("\n    ")}` : `✓ offline (worker active, desk drew from its own copy: ${JSON.stringify(seen)})`);
  await browser.close();
  server.close();
  process.exit(issues.length ? 1 : 0);
})();
