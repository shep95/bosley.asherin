/**
 * drives the living wallpaper (components/Ambient.astro): scroll depth and
 * parallax, the pointer lantern, and the rising gold dust. one rAF loop, css
 * variables written through cssom, paused when the tab is hidden, and only
 * the scroll veil under prefers-reduced-motion.
 */
export function startAmbient() {
  const el = document.querySelector<HTMLElement>("[data-ambient]");
  if (!el || el.dataset.started) return;
  el.dataset.started = "1";
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hover = matchMedia("(hover: hover)").matches;

  // the dawn plays once per visit
  if (sessionStorage.getItem("bosley:dawned")) root.classList.add("dawned");
  else setTimeout(() => { root.classList.add("dawned"); sessionStorage.setItem("bosley:dawned", "1"); }, 2200);

  const cv = el.querySelector<HTMLCanvasElement>(".ambient-dust");
  const ctx = cv && !reduced ? cv.getContext("2d") : null;
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  type Mote = { x: number; y: number; r: number; v: number; drift: number; phase: number; tw: number };
  let motes: Mote[] = [];
  const size = () => {
    if (!cv || !ctx) return;
    cv.width = Math.round(innerWidth * dpr);
    cv.height = Math.round(innerHeight * dpr);
    const n = Math.round(Math.min(46, (innerWidth * innerHeight) / 32000));
    motes = Array.from({ length: n }, () => ({
      x: Math.random() * cv.width, y: Math.random() * cv.height,
      r: (0.5 + Math.random() * 1.6) * dpr, v: (0.08 + Math.random() * 0.22) * dpr,
      drift: (Math.random() - 0.5) * 0.12 * dpr, phase: Math.random() * Math.PI * 2, tw: 0.6 + Math.random() * 1.4,
    }));
  };
  size();
  addEventListener("resize", size);

  let px = 0.5, py = 0.3, lx = 0.5, ly = 0.3;
  if (hover && !reduced) addEventListener("pointermove", (e) => { px = e.clientX / innerWidth; py = e.clientY / innerHeight; }, { passive: true });

  // one soft mote, drawn once; each frame only stamps it (no gradients built per frame)
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 32;
  const sctx = sprite.getContext("2d");
  if (sctx) {
    const g = sctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255, 236, 190, 1)");
    g.addColorStop(1, "rgba(249, 209, 131, 0)");
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 32, 32);
  }

  /*
   * the governor: motion is a gift, never a tax. a device that cannot hold a
   * smooth frame rate (or says it is short of memory, cores or data) gets the
   * same wallpaper standing still: no breathing, rays or dust, so the glass
   * above it is drawn once instead of sixty times a second. decided once per
   * visit and remembered for the session.
   */
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const modest = (nav.deviceMemory ?? 8) <= 2 || (nav.hardwareConcurrency ?? 8) <= 2 || nav.connection?.saveData === true;
  let calm = reduced || modest || sessionStorage.getItem("bosley:calm") === "1";
  const settle = () => {
    calm = true;
    root.classList.add("calm");
    try { sessionStorage.setItem("bosley:calm", "1"); } catch { /* private mode */ }
    if (ctx && cv) ctx.clearRect(0, 0, cv.width, cv.height);
  };
  if (calm) root.classList.add("calm");
  let slow = 0;
  let judged = 0;
  let prev = 0;

  let raf = 0;
  let last = -1;
  let drawn = 0;
  const frame = (t: number) => {
    raf = 0;
    if (document.hidden) { prev = 0; return; }
    // judge the first few seconds of real frames; skip the first second while the page settles
    if (!calm && prev && judged < 240) {
      const dt = t - prev;
      if (performance.now() > 1500 && dt < 250) {
        judged++;
        if (dt > 24) slow++;
        if (judged >= 90 && slow / judged > 0.4) settle();
      }
    }
    prev = t;
    const y = scrollY;
    if (y !== last) {
      last = y;
      const h = innerHeight || 1;
      const depth = Math.min(1, Math.max(0, (y - h * 0.15) / (h * 1.1)));
      el.style.setProperty("--depth", depth.toFixed(calm ? 1 : 3));
      if (!calm) el.style.setProperty("--parallax", `${Math.min(y * 0.06, 90).toFixed(1)}px`);
    }
    if (calm) return; // standing still: the loop wakes only when the page scrolls
    if (hover) {
      lx += (px - lx) * 0.06;
      ly += (py - ly) * 0.06;
      el.style.setProperty("--lx", `${(lx * 100).toFixed(2)}%`);
      el.style.setProperty("--ly", `${(ly * 100).toFixed(2)}%`);
    }
    // dust drifts slowly: thirty frames a second is all it needs
    if (ctx && cv && t - drawn > 32) {
      drawn = t;
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (const m of motes) {
        m.y -= m.v * 2;
        m.x += (m.drift + Math.sin(t / 2400 + m.phase) * 0.12 * dpr) * 2;
        if (m.y < -10) { m.y = cv.height + 10; m.x = Math.random() * cv.width; }
        ctx.globalAlpha = 0.18 + 0.45 * (0.5 + 0.5 * Math.sin(t / (900 * m.tw) + m.phase));
        const d = m.r * 6;
        ctx.drawImage(sprite, m.x - d / 2, m.y - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
    }
    raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener("scroll", kick, { passive: true });
  document.addEventListener("visibilitychange", kick);
  kick();
}
