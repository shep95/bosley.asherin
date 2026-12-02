import { describe, expect, it } from "vitest";
import { playable } from "../src/desk/server/feed-sources";

describe("a stream is listed only when it can really play", () => {
  it("needs a playlist and permission for other sites to read it", () => {
    expect(playable(200, "*", "#EXTM3U\n#EXT-X-VERSION:3")).toBe(true);
    expect(playable(200, "https://bosley.asherin.com", "#EXTM3U")).toBe(true);
  });
  it("refuses a broadcaster that does not allow embedding", () => {
    expect(playable(200, null, "#EXTM3U")).toBe(false);
    expect(playable(200, "https://www.broadcaster.example", "#EXTM3U")).toBe(false);
  });
  it("refuses an address that is off air or answers with a web page", () => {
    expect(playable(404, "*", "")).toBe(false);
    expect(playable(200, "*", "<!doctype html>")).toBe(false);
  });
});
