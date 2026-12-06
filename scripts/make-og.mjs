/**
 * One share card per desk (public/og/<desk>.jpg, 1200×630), drawn at build
 * time from the desk's own title and blurb, so a shared desk link shows what
 * it is instead of the site's general card. No metadata is written (sharp's
 * JPEG output carries none), so the image scrub passes.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const src = fs.readFileSync(new URL("../src/desk/desks.ts", import.meta.url), "utf8");
const desks = [...src.matchAll(/\{ to: "([^"]+)", label: "([^"]+)", (?:(?:hidden|end): true, )?title: "([^"]+)", blurb: "((?:[^"\\]|\\.)*)"/g)].map((m) => ({ to: m[1], label: m[2], title: m[3], blurb: m[4].replace(/\\'/g, "'") }));
const out = new URL("../public/og/", import.meta.url).pathname;
fs.mkdirSync(out, { recursive: true });
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const wrap = (s, n) => {
  const lines = [];
  let line = "";
  for (const w of s.split(" ")) {
    if ((line + " " + w).trim().length > n) { lines.push(line.trim()); line = w; } else line += " " + w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.slice(0, 3);
};
for (const d of desks) {
  const name = d.to === "/global" ? "global" : d.to.split("/").pop();
  const words = d.title.split(" ");
  const last = words.pop();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#100F0F"/>
  <rect x="0" y="0" width="1200" height="6" fill="#E1B363"/>
  <circle cx="92" cy="116" r="7" fill="#879A39"/>
  <text x="112" y="124" font-family="DejaVu Sans Mono, monospace" font-size="24" letter-spacing="6" fill="#878580">BOSLEY GLOBAL DESK · ${esc(d.label.toUpperCase())}</text>
  <text x="80" y="300" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-weight="700" font-size="${Math.min(92, Math.floor(1900 / Math.max(10, d.title.length)))}" letter-spacing="-3" fill="#CECDC3">${esc(words.join(" "))} <tspan fill="#878580">${esc(last)}</tspan></text>
  ${wrap(d.blurb, 58).map((l, k) => `<text x="80" y="${390 + k * 46}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="34" fill="#B7B5AC">${esc(l)}</text>`).join("\n  ")}
  <text x="80" y="580" font-family="DejaVu Sans Mono, monospace" font-size="24" fill="#E1B363">bosley.asherin.com${esc(d.to)}</text>
</svg>`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(out, `${name}.jpg`));
}
console.log(`og: ${desks.length} desk cards`);
