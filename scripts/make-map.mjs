// Draws src/desk/worldmap.ts from Natural Earth (via world-atlas, public domain): one svg path per country.
// Run by hand when the catalogue of countries changes: node scripts/make-map.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { feature } from "topojson-client";
import { geoNaturalEarth1, geoPath } from "d3-geo";

const topo = JSON.parse(readFileSync("node_modules/world-atlas/countries-110m.json", "utf8"));
const catalog = readFileSync("src/desk/catalog.ts", "utf8");
const names = new Map([...catalog.matchAll(/(?:^|[;`\s])([A-Z]{2})\|([^|;`]+)\|/g)].map((m) => [m[2].trim().toLowerCase(), m[1]]));
const ALIAS = { "united states of america": "US", "dem. rep. congo": "CD", "congo": "CG", "dominican rep.": "DO", "central african rep.": "CF", "s. sudan": "SS", "eq. guinea": "GQ", "côte d'ivoire": "CI", "bosnia and herz.": "BA", "czechia": "CZ", "macedonia": "MK", "north macedonia": "MK", "eswatini": "SZ", "solomon is.": "SB", "timor-leste": "TL", "w. sahara": "EH", "falkland is.": "FK", "greenland": "GL", "taiwan": "TW", "palestine": "PS", "kosovo": "XK", "n. cyprus": null, "somaliland": null, "antarctica": null, "fr. s. antarctic lands": null, "new caledonia": "NC", "puerto rico": "PR", "south korea": "KR", "north korea": "KP", "russia": "RU", "iran": "IR", "syria": "SY", "laos": "LA", "vietnam": "VN", "brunei": "BN", "turkey": "TR", "tanzania": "TZ", "bolivia": "BO", "venezuela": "VE", "moldova": "MD", "gambia": "GM", "bahamas": "BS", "myanmar": "MM", "kyrgyzstan": "KG", "slovakia": "SK", "egypt": "EG", "yemen": "YE" };
const project = geoNaturalEarth1().fitExtent([[4, 4], [996, 496]], { type: "Sphere" });
const path = geoPath(project);
const out = {};
const missed = [];
for (const f of feature(topo, topo.objects.countries).features) {
  const n = f.properties.name.toLowerCase();
  const iso = n in ALIAS ? ALIAS[n] : names.get(n);
  if (iso === null) continue;
  if (!iso) { missed.push(f.properties.name); continue; }
  const d = path(f)?.replace(/(\d+\.\d)\d+/g, "$1");
  if (d) out[iso] = (out[iso] ?? "") + d;
}
if (missed.length) console.warn("no match:", missed.join(", "));
writeFileSync("src/desk/worldmap.ts", `/** Drawn by scripts/make-map.mjs from Natural Earth (public domain), Natural Earth projection, 1000 × 500. */\nexport const WORLD: Record<string, string> = ${JSON.stringify(out)};\n`);
console.log(Object.keys(out).length, "countries,", JSON.stringify(out).length, "bytes");
