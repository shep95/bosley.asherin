import { describe, expect, it } from "vitest";
import { parseCalendar } from "../src/desk/server/people";
import { AGENCIES, countryByIso } from "../src/desk/catalog";

// trimmed from Wikipedia's "2026 national electoral calendar" as served on 2026-12-02
const TEXT = `==January==
* 11 January:
** [[Elections in Benin|Benin]], [[2026 Beninese parliamentary election|Parliament]]<ref>{{Cite web |date=2025-10-08 |title=x |url=https://example.org}}</ref>
** [[Elections in Myanmar|Myanmar]], [[2025–26 Myanmar general election|Parliament (2nd phase)]]
* 15 January: [[Elections in Uganda|Uganda]], [[2026 Ugandan general election|President and Parliament]]<ref>x</ref>
==Unknown date==
* [[Elections in Haiti|Haiti]], [[Next Haitian general election|President and Parliament]]`;

describe("the electoral calendar", () => {
  const got = parseCalendar(TEXT, 2026);
  it("reads dated lines and the countries nested under a shared date", () => {
    expect(got.slice(0, 3).map((e) => [e.date, e.iso2, e.what])).toEqual([
      ["2026-01-11", "BJ", "Parliament"],
      ["2026-01-11", "MM", "Parliament (2nd phase)"],
      ["2026-01-15", "UG", "President and Parliament"],
    ]);
    expect(got[2]!.url).toBe("https://en.wikipedia.org/wiki/2026_Ugandan_general_election");
  });
  it("keeps an election with no date set, without inventing one", () => {
    expect(got[3]).toMatchObject({ date: null, month: null, country: "Haiti", iso2: "HT" });
  });
});

describe("agencies", () => {
  it("every agency belongs to a known country or a multinational body", () => {
    for (const a of AGENCIES) expect(countryByIso.has(a.country) || ["EU", "XX", "HK"].includes(a.country), `${a.country} ${a.name}`).toBe(true);
  });
  it("covers intelligence and cyber for well over a hundred nations", () => {
    expect(new Set(AGENCIES.filter((a) => a.kind === "Intelligence").map((a) => a.country)).size).toBeGreaterThan(140);
    expect(new Set(AGENCIES.filter((a) => a.kind === "Cyber security").map((a) => a.country)).size).toBeGreaterThan(100);
  });
});

import { siteOf } from "../src/desk/server/people";
describe("who owns a newsroom", () => {
  it("reads the outlet's own site from its feed address", () => {
    expect(siteOf("https://feeds.npr.org/1001/rss.xml")).toBe("npr.org");
    expect(siteOf("https://rss.nytimes.com/services/xml/rss/nyt/US.xml")).toBe("nytimes.com");
    expect(siteOf("https://www.lemonde.fr/rss/une.xml")).toBe("lemonde.fr");
    expect(siteOf("not a url")).toBeNull();
  });
});
