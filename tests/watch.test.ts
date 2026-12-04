import { describe, expect, it } from "vitest";
import { govCountryOf, govSuffix } from "../src/desk/gov";
import { govPages, parseSitemap } from "../src/desk/server/watch";

describe("government endings", () => {
  it("knows the ones that are not gov.<cc>", () => {
    expect(govSuffix("US")).toEqual({ suffix: "gov", assumed: false });
    expect(govSuffix("FR").suffix).toBe("gouv.fr");
    expect(govSuffix("JP").suffix).toBe("go.jp");
    expect(govSuffix("XX")).toEqual({ suffix: "gov.xx", assumed: true });
  });
  it("only accepts hosts under a government ending", () => {
    const codes = ["US", "GB", "NG", "FR"];
    expect(govCountryOf("cbn.gov.ng", codes)).toBe("NG");
    expect(govCountryOf("www.gov.uk", codes)).toBe("GB");
    expect(govCountryOf("nasa.gov", codes)).toBe("US");
    expect(govCountryOf("example.com", codes)).toBeNull();
    expect(govCountryOf("notgov.ng", codes)).toBeNull();
    expect(govCountryOf("evilgov.uk", codes)).toBeNull();
  });
});

describe("sitemaps", () => {
  const map = `<?xml version="1.0"?><urlset><url><loc>https://a.gov.ng/old</loc><lastmod>2026-01-02</lastmod></url><url><loc><![CDATA[https://a.gov.ng/new?x=1&amp;y=2]]></loc><lastmod>2026-11-30T10:00:00Z</lastmod></url><url><loc>javascript:alert(1)</loc></url></urlset>`;
  it("reads addresses and dates, and drops what is not a web address", () => {
    const p = parseSitemap(map);
    expect(p.urls).toHaveLength(2);
    expect(p.urls[1]).toEqual({ loc: "https://a.gov.ng/new?x=1&y=2", lastmod: "2026-11-30T10:00:00.000Z" });
  });
  it("lists a site's pages newest first", async () => {
    const r = await govPages("a.gov.ng", async (u) => (u.endsWith("/sitemap.xml") ? map : ""));
    expect(r.dated).toBe(true);
    expect(r.pages[0]!.url).toContain("/new");
  });
  it("follows an index into its newest parts, on the same site only", async () => {
    const index = `<sitemapindex><sitemap><loc>https://a.gov.ng/s1.xml</loc><lastmod>2026-12-01</lastmod></sitemap><sitemap><loc>https://elsewhere.example/s.xml</loc><lastmod>2026-12-02</lastmod></sitemap></sitemapindex>`;
    const asked: string[] = [];
    const r = await govPages("a.gov.ng", async (u) => { asked.push(u); return u.endsWith("/sitemap.xml") ? index : u.endsWith("/s1.xml") ? map : ""; });
    expect(asked).not.toContain("https://elsewhere.example/s.xml");
    expect(r.pages).toHaveLength(2);
  });
  it("says so when a site has no sitemap", async () => {
    const r = await govPages("a.gov.ng", async () => "<html>");
    expect(r.pages).toHaveLength(0);
    expect(r.note).toMatch(/no sitemap/);
  });
});

describe("wallet kinds", () => {
  it("names an address by its form", async () => {
    const { btcKind } = await import("../src/desk/server/watch");
    expect(btcKind("1FeexV6bAHb8ybZjqQMjJrcCrHGW9sb6uF")).toMatch(/legacy/);
    expect(btcKind("34xp4vRoCGJym3xR7yCVPFHoCNxv4Twseo")).toMatch(/script/);
    expect(btcKind("bc1qazcm763858nkj2dj986etajv6wquslv8uxwczt")).toMatch(/single key/);
    expect(btcKind("bc1qgdjqv0av3q56jvd82tkdjpy7gdp9ut8tlqmgrpmv24sq90ecnvqqjwvw97")).toMatch(/shared/);
  });
});
