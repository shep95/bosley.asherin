/** Draws the link-preview image (public/og-image.jpg) and the app icons in the Flexoki dark theme: node scripts/make-share-image.cjs */
const { chromium } = require("playwright"); const sharp = require("sharp"); const path = require("path");
const root = path.resolve(__dirname, "..");
const font = (pkg, f) => "data:font/woff2;base64," + require("fs").readFileSync(path.join(root, "node_modules/@fontsource-variable", pkg, "files", f)).toString("base64");
const css = `
@font-face{font-family:G;src:url(${font("geist","geist-latin-wght-normal.woff2")});font-weight:100 900}
@font-face{font-family:M;src:url(${font("geist-mono","geist-mono-latin-wght-normal.woff2")});font-weight:100 900}
*{box-sizing:border-box;margin:0}body{background:#100F0F;color:#CECDC3;font-family:G}
.m{font-family:M;text-transform:uppercase;letter-spacing:.14em;font-size:15px;color:#878580}
.tag{font-family:M;font-weight:700;font-size:13px;letter-spacing:.1em;background:#CECDC3;color:#100F0F;padding:4px 8px;border-radius:3px;text-transform:uppercase}
.otag{font-family:M;font-size:13px;letter-spacing:.1em;border:1px solid #575653;color:#CECDC3;padding:4px 8px;border-radius:3px;text-transform:uppercase}`;
const og = `<style>${css}
.og{width:1200px;height:630px;padding:56px 64px;display:flex;flex-direction:column;position:relative}
.top{display:flex;justify-content:space-between;align-items:center}
h1{font-size:168px;font-weight:700;letter-spacing:-.055em;line-height:.9;margin-top:54px}
.sub{font-size:34px;font-weight:500;letter-spacing:-.02em;color:#878580;margin-top:18px}
.rule{border-top:1px dashed #403E3C;margin-top:34px}
.row{display:flex;gap:10px;margin-top:26px;flex-wrap:wrap}
.sw{position:absolute;left:0;right:0;bottom:0;display:flex;height:74px}
.sw div{flex:1;display:flex;align-items:flex-end;padding:10px 14px;font-family:M;font-size:12px;letter-spacing:.06em}
.ticks{position:absolute;right:64px;top:150px;bottom:110px;width:10px;background:repeating-linear-gradient(to bottom,#403E3C 0 1px,transparent 1px 22px)}
</style><div class="og"><div class="top"><span class="m"><span style="color:#CECDC3">■</span>&nbsp; bosley.asherin.com</span><span class="otag">an aureon software</span></div>
<h1>Bosley</h1><p class="sub">The world, live. Straight from the source.</p><div class="rule"></div>
<div class="row"><span class="tag">197 nations</span><span class="otag">every nation's own press</span><span class="otag">markets</span><span class="otag">wealth</span><span class="otag">live newsrooms</span><span class="otag">no keys · no tracking</span></div>
<div class="ticks"></div>
<div class="sw">${[["#CECDC3","#100F0F","200"],["#9F9D96","#100F0F","400"],["#878580","#100F0F","500"],["#6F6E69","#CECDC3","600"],["#575653","#CECDC3","700"],["#403E3C","#CECDC3","800"],["#343331","#CECDC3","850"],["#282726","#CECDC3","900"],["#1C1B1A","#878580","950"]].map(([b,c,n])=>`<div style="background:${b};color:${c}">${n}</div>`).join("")}</div></div>`;
const icon = (pad) => `<style>${css}body{background:transparent}.i{width:512px;height:512px;background:#100F0F;display:grid;place-items:center}.b{width:${512-pad*2}px;height:${512-pad*2}px;background:#CECDC3;border-radius:${pad?56:0}px;display:grid;place-items:center;font-family:M;font-weight:800;font-size:${pad?300:260}px;color:#100F0F;line-height:1}</style><div class="i"><div class="b">B</div></div>`;
(async () => {
  const b = await chromium.launch(require("fs").existsSync("/opt/pw-browsers/chromium") ? { executablePath: "/opt/pw-browsers/chromium" } : {});
  const shot = async (html, w, h, scale = 1) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale }); await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300); const buf = await p.screenshot(); await p.close(); return buf; };
  await sharp(await shot(og, 1200, 630)).jpeg({ quality: 90 }).toFile(root + "/public/og-image.jpg");
  const ic = await shot(icon(56), 512, 512), mask = await shot(icon(0), 512, 512);
  for (const [n, s] of [["favicon.png", 512], ["favicon-192.png", 192], ["favicon-32.png", 32], ["apple-touch-icon.png", 180]]) await sharp(ic).resize(s, s).png().toFile(root + "/public/" + n);
  await sharp(mask).png().toFile(root + "/public/icon-maskable-512.png");
  await b.close();
})();
