import { describe, expect, it } from "vitest";
import { readLive } from "../src/desk/server/feed-sources";

// trimmed from what youtube.com/@aljazeeraenglish/live served on 2026-12-02
const NEW = `..."contents":{"twoColumnWatchNextResults":{"results":{"results":{"contents":[{"videoPrimaryInfoRenderer":{"title":{"runs":[{"text":"🔴 Al Jazeera English | Live"}]},"viewCount":{"videoViewCountRenderer":{"viewCount":{"runs":[{"text":"6,321"},{"text":" watching now"}]},"isLive":true,"extraShortViewCount":{"simpleText":"6.3K"},"entityKey":"EgtnQ05lRFdDSTB2byDCASgB","originalViewCount":"6321"}}}}]}}}}`;
const OLD = `<link rel="canonical" href="https://www.youtube.com/watch?v=DBkiOifHkVE"><meta name="title" content="Tutte le news di Sky TG24">"isLiveNow":true,"startTimestamp":"2026-04-04T17:23:50+00:00"`;
const OFF = `<link rel="canonical" href="https://www.youtube.com/channel/UCxyz">"isLiveNow":false`;

describe("live detection", () => {
  it("reads the newer watch page: id from the entity key, exact viewers", () => {
    expect(readLive("aljazeeraenglish", NEW)).toEqual({ handle: "aljazeeraenglish", id: "gCNeDWCI0vo", title: "Al Jazeera English | Live", viewers: 6321, since: null });
  });
  it("reads the classic watch page", () => {
    expect(readLive("SkyTG24", OLD)?.id).toBe("DBkiOifHkVE");
  });
  it("says nothing for a channel that is off air", () => {
    expect(readLive("x", OFF)).toBeNull();
  });
});
