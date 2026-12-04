import { describe, expect, it } from "vitest";
import { extract, isPrivate, plain, safeUrl } from "../src/lib/server/reader";

describe("the reader refuses addresses that are not public sites", () => {
  it.each(["http://example.com/a", "https://127.0.0.1/a", "https://localhost/a", "https://[::1]/a", "https://user:pw@example.com/", "https://example.com:8443/a", "https://intranet/a", "https://db.internal/a", "file:///etc/passwd", "https://bosley.asherin.com/api/posts", "not a url"])("%s", (u) => {
    expect(safeUrl(u)).toBeNull();
  });
  it("lets an ordinary https page through, without its fragment", () => {
    expect(safeUrl("https://www.example.com/news/story?id=3#comments")?.href).toBe("https://www.example.com/news/story?id=3");
  });
  it.each(["10.0.0.5", "127.0.0.1", "169.254.169.254", "172.20.1.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"])("%s is private", (ip) => {
    expect(isPrivate(ip)).toBe(true);
  });
  it.each(["8.8.8.8", "151.101.1.69", "2606:4700::6810:84e5", "172.32.0.1"])("%s is public", (ip) => {
    expect(isPrivate(ip)).toBe(false);
  });
});

describe("the reader takes the article and leaves the page furniture", () => {
  const long = (s: string) => `${s} This sentence pads the paragraph so it is clearly body text and not a label.`;
  const html = `<html><head><title>Fallback</title><meta property="og:title" content="Rates held &amp; markets calm"><meta property="og:site_name" content="The Example"><meta name="author" content="A. Writer"><meta property="article:published_time" content="2026-12-03T10:00:00Z"></head>
  <body><nav><p>${long("Menu item that must never appear in the article at all.")}</p></nav>
  <article><h1>Rates held</h1><p>${long("The central bank held its rate on Thursday.")}</p><script>var p = "<p>not text</p>";</script>
  <h2>What happens next</h2><p>${long("Analysts expect a cut in <a href='/x'>the spring</a>.")}</p><blockquote>${long("We will be patient.")}</blockquote>
  <p>Advertisement</p><aside><p>${long("Related: something else entirely that is not this story.")}</p></aside><h2>More from us</h2></article>
  <footer><p>${long("Copyright the example company, all rights reserved everywhere.")}</p></footer></body></html>`;
  const a = extract(html, new URL("https://www.example.com/story"));
  it("reads the headline, site, byline and date", () => {
    expect(a.title).toBe("Rates held & markets calm");
    expect(a.site).toBe("The Example");
    expect(a.byline).toBe("A. Writer");
    expect(a.published).toBe("2026-12-03T10:00:00.000Z");
  });
  it("keeps paragraphs, subheadings and quotations in order, links flattened", () => {
    expect(a.blocks.map((b) => b.t)).toEqual(["p", "h", "p", "q"]);
    expect(a.blocks[2]!.text).toContain("in the spring.");
  });
  it("drops menus, scripts, asides, adverts, footers and a trailing subheading", () => {
    const all = a.blocks.map((b) => b.text).join(" ");
    expect(all).not.toMatch(/Menu item|not text|Related|Advertisement|Copyright|More from us/);
  });
  it("turns markup and entities into plain words", () => {
    expect(plain("<b>Caf&eacute;</b> &amp; &#8220;bar&#8221;&nbsp;&#x2014; ok")).toBe("Caf&eacute; & “bar” — ok");
  });
});
