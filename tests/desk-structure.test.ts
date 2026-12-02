import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DESKS } from "../src/desk/desks";
import { OUTLETS } from "../src/desk/outlets";
import { POLL } from "../src/desk/api";
import { SOURCES } from "../src/desk/sources";
import { CHANNELS } from "../src/desk/streams";
import { countryByIso } from "../src/desk/catalog";

const app = readFileSync(new URL("../src/desk/GlobalApp.tsx", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/pages/api/feed.ts", import.meta.url), "utf8");

describe("the desk's structure holds together", () => {
  it("every tab has a view and every view has a tab", () => {
    const views = [...app.matchAll(/"(\/global[^"]*)": lazy\(/g)].map((m) => m[1]).sort();
    expect(views).toEqual(DESKS.map((d) => d.to).sort());
    expect(new Set(views).size).toBe(views.length);
  });
  it("every source the browser polls is one the server serves", () => {
    for (const src of Object.keys(SOURCES)) expect(route, src).toContain(`case "${src}"`);
    expect(Object.keys(POLL).sort()).toEqual(Object.keys(SOURCES).sort());
  });
  it("outlet ids are unique within a country and every feed is https", () => {
    for (const [iso, list] of Object.entries(OUTLETS)) {
      expect(new Set(list.map((x) => x.id)).size, iso).toBe(list.length);
      for (const x of list) expect(x.url, x.id).toMatch(/^https:\/\//);
    }
  });
  it("stream channels are unique and belong to a known country", () => {
    expect(new Set(CHANNELS.map((c) => c.handle.toLowerCase())).size).toBe(CHANNELS.length);
    for (const c of CHANNELS) expect(countryByIso.has(c.iso2) || c.iso2 === "HK", c.handle).toBe(true);
  });
});
