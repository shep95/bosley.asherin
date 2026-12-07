/*
 * bosley's offline worker (not the old app's /sw.js kill switch).
 *
 * the desk keeps working on a plane: pages and their hashed files are kept
 * after a visit, and the last good answer to each desk question is kept and
 * served when the network is gone (the desk already says "you are offline"
 * and shows when each figure was read). nothing about the reader is kept;
 * only public pages and public figures. caches are named bosley-* and capped.
 */
const PAGES = "bosley-pages-v1";
const FILES = "bosley-files-v1";
const FEED = "bosley-feed-v1";
const KEEP = [PAGES, FILES, FEED];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("bosley-") && !KEEP.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await c.delete(k);
}

async function networkFirst(req, name, max) {
  const c = await caches.open(name);
  try {
    const res = await fetch(req);
    if (res.ok) { await c.put(req, res.clone()); void trim(name, max); }
    return res;
  } catch {
    const hit = await c.match(req, { ignoreVary: true });
    if (hit) return hit;
    throw new Error("offline");
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // hashed build files never change: the cache first
  if (url.pathname.startsWith("/_astro/")) {
    event.respondWith(caches.open(FILES).then(async (c) => (await c.match(req)) ?? fetch(req).then((res) => { if (res.ok) { void c.put(req, res.clone()); void trim(FILES, 200); } return res; })));
    return;
  }
  // the desk's public answers: fresh when online, the last good one when not
  if (url.pathname === "/api/feed") { event.respondWith(networkFirst(req, FEED, 250)); return; }
  // pages: fresh when online, the copy from the last visit when not
  if (req.mode === "navigate" && (url.pathname === "/" || url.pathname.startsWith("/global"))) {
    event.respondWith(networkFirst(req, PAGES, 40));
  }
});
