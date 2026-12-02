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

  let raf = 0;
  let last = -1;
  const frame = (t: number) => {
    raf = 0;
    if (document.hidden) return;
    const y = scrollY;
    if (y !== last) {
      last = y;
      const h = innerHeight || 1;
      const depth = Math.min(1, Math.max(0, (y - h * 0.15) / (h * 1.1)));
      el.style.setProperty("--depth", depth.toFixed(3));
      el.style.setProperty("--parallax", `${Math.min(y * 0.06, 90).toFixed(1)}px`);
    }
    if (hover && !reduced) {
      lx += (px - lx) * 0.06;
      ly += (py - ly) * 0.06;
      el.style.setProperty("--lx", `${(lx * 100).toFixed(2)}%`);
      el.style.setProperty("--ly", `${(ly * 100).toFixed(2)}%`);
    }
    if (ctx && cv) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (const m of motes) {
        m.y -= m.v;
        m.x += m.drift + Math.sin(t / 2400 + m.phase) * 0.12 * dpr;
        if (m.y < -10) { m.y = cv.height + 10; m.x = Math.random() * cv.width; }
        const a = 0.18 + 0.45 * (0.5 + 0.5 * Math.sin(t / (900 * m.tw) + m.phase));
        const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 3);
        g.addColorStop(0, `rgba(255, 236, 190, ${a})`);
        g.addColorStop(1, "rgba(249, 209, 131, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (!reduced) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener("scroll", kick, { passive: true });
  document.addEventListener("visibilitychange", kick);
  kick();
}
