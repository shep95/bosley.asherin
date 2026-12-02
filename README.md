# bosley

a quiet room on the internet. a blog with anonymous, text-only conversation under every post.
no accounts, no ads, no tracking, no database.

- **site:** [Astro](https://astro.build) 7, static html for every page, zero javascript you didn't write
- **comments:** two small vercel functions (`/api/challenge`, `/api/comments`); each comment is one json file in vercel blob (object storage, not a database)
- **hosting:** vercel; pages come from the cdn, and an edge guard (`src/middleware.ts`) sits in front of the comment api
- **look:** the wallpaper is the palette — gold `#f9d183`, amber `#e1b363`, bronze `#926d38`, umber `#624c2d` and the black it falls into. it is alive (it breathes, light rays drift, gold dust rises, a lantern follows the pointer) and the page follows it downward: you start in the gold and the photograph's black rises as you read. surfaces are smoked clear glass. every value is a token in `src/styles/global.css` (see `/styleguide`), and `tests/contrast.test.ts` holds every text token to wcag against the brightest streak
- **global desk:** `/global` and its desks, in tabs (`src/desk/desks.ts` is the one list): every country's news from its own outlets, well-known and lesser-known (`outlets.ts`, `outlets-more.ts`; 186 countries), with "the other side"; livestreams (89 broadcasters' own streams, no platform in between, listed only while the stream answers; up to four side by side on `/watch`); elections (every country's national votes this year and next, from wikipedia's electoral calendar); charts (37 stock indexes, every currency, 14 world benchmarks, each with unusual days marked by a stated rule and that day's press or public record attached; a follow-the-sun band of exchange sessions); a file per country with side-by-side comparison; economies; wealth; living; banks; crypto; technology; travel (fares quoted by the operators themselves: ryanair's fare finder, flixbus's route data, carnival's and norwegian's sailing searches, and every airline of a country from wikidata; `server/travel.ts`); founders (the hundred richest self-made people on forbes' real-time list, with listed equity, photographs relayed from wikimedia commons through `/api/face`, and one row stated by aureon and labelled so); agencies (including every country's intelligence and cyber-security agencies, `agencies-intel.ts`). the overview carries a world map as the way in (`worldmap.ts`, drawn by `scripts/make-map.mjs` from natural earth), "one event, every framing" (headlines grouped by event across the world wire, `cluster()` in `server/feed-sources.ts`), the world pulse, a sixty-second briefing the browser can read aloud, and "my desk" (pinned countries, kept on the device). one search (`/` or ctrl/⌘ k) covers all of it. `/status` shows whether each source is answering. live data straight from the source, **no api keys**: publishers' and institutions' own rss/atom feeds (bbc, al jazeera, guardian, npr, france 24, dw, nyt, cnbc, ars technica, the verge, coindesk, the fed, ecb, bank of england, bis, nasa, esa, nature), the ecb's reference-rate file, the world bank and bis data portals, yahoo finance's public chart feed (the nearest keyless record of index and commodity prices; exchanges license their own), wikipedia's current-events pages (the dated record for past market moves), coinbase exchange order books, public bitcoin and ethereum nodes, and the open gdelt index for per-country and per-person search (links go to the original publisher). one relay, `/api/feed`, fetches them (browsers can't, no cors) and keeps answers in function memory (each publisher feed is read at most once per two minutes however readers filter; a failed upstream serves its last good answer); reader-facing sources are then cached at vercel's edge for their declared ttl (stale-while-revalidate, a day of stale-if-error), so a crowd is served by the cdn and the function runs about once per source per ttl; upkeep sources and every writing route (challenge, posts, comments) are never shared-cached, and `scripts/check-dist.mjs` enforces that. sources and their cadence are declared once, in `src/desk/sources.ts`, for server and browser alike. the desk is react, mounted by an ordinary bundled script (`src/desk/mount.tsx`) so the csp stays `script-src 'self'` / `style-src 'self'`; its code lives in `src/desk` with its own typecheck

## write a post

a post is a markdown file. that's the whole publishing system.

1. add `src/content/posts/my-post.md`:

   ```md
   ---
   title: on writing by lamplight
   description: one sentence for the feed, search results and share cards.
   date: 2026-11-23
   tags: [writing, attention]        # optional, lower-case-with-dashes, up to 6
   cover: ../../assets/lamp.jpg      # optional; put the image in src/assets
   coverAlt: a desk lamp in a dark room
   comments: true                    # default true
   draft: false                      # drafts show only in `npm run dev`
   ---

   your words, in markdown.
   ```

2. commit and push. vercel builds it; the post is live at `/p/my-post` with its own
   rss entry, sitemap entry, open graph card and `BlogPosting` structured data.

files whose name starts with `_` are ignored, so `_ideas.md` stays private to the repo.

## images carry nothing hidden

phones and cameras write gps location, device serial numbers, dates and editing history
into photos. bosley removes all of it, three times over:

1. `npm run images:scrub` rewrites any image in `src/` or `public/` that carries exif, gps,
   xmp, iptc or icc data (orientation is baked in first, so photos stay upright). run it
   before committing a new image — the originals live in git history forever.
2. the build re-encodes every post image to webp at several sizes, with no metadata.
   images under 4 kb are written straight into the page as data urls.
3. the build scrubs its own output again, and ci fails if any committed or published image
   still carries metadata (`npm run images:check`).

## how the conversation works

- **anonymous by default.** a commenter can pick a name; if they do, their browser makes a
  private signing key (it never leaves the device) and signs each comment. everyone sees the
  same short `◆ tag` on everything they sign, so no one else can borrow it.
- **plain text only.** comments are rendered with `textContent`, never as html. 2–1,000
  characters, at most two links; invisible and direction-spoofing characters are removed.
- **no accounts, still no spam.** posting needs a proof-of-work: the browser finds a hash with
  18 leading zero bits (about a second, done while the person types). challenges are signed by
  the server, bound to one post, expire in ten minutes and can't be replayed. there's also a
  per-connection limit of 5 comments per 10 minutes, held in memory under a salted hash.
- **nothing identifying is stored.** a comment file holds the words, the chosen name, the
  public key and signature (if signed), the minute it was posted, and a sha-256 of the private
  delete token. no ip, no device, no location.
- **removal.** the author can remove their comment from the same browser (it holds the delete
  token). the owner can remove any comment with `BOSLEY_ADMIN_KEY`:

  ```sh
  curl -X DELETE https://bosley.asherin.com/api/comments \
    -H "authorization: Bearer $BOSLEY_ADMIN_KEY" -H "content-type: application/json" \
    -d '{"post":"my-post","id":"01J…"}'
  ```

## run it locally

```sh
npm ci
npm run dev        # http://localhost:4321 — comments use an in-memory store
npm run check      # images, typecheck, tests, production build — what ci runs
```

## deploy (vercel)

the project `bosley.asherin` builds from `main` (production) and every other branch (previews).
it needs, for production and preview:

| variable | what |
| --- | --- |
| `POW_SECRET` | 32+ random characters (`openssl rand -hex 32`); signs proof-of-work challenges |
| `BLOB_READ_WRITE_TOKEN` | added when a blob store is connected to the project |
| `BLOB_ACCESS` | `private` (default) or `public`, matching the store |
| `BOSLEY_ADMIN_KEY` | optional, 32+ characters; owner removal of any comment |

without `POW_SECRET` or a blob store, the site still works and the conversation shows
“resting” instead of failing.

## security

- csp: `default-src 'self'` with no inline scripts or styles, `require-trusted-types-for 'script'`,
  `frame-ancestors 'none'`, plus hsts, coop/coep/corp and a deny-all permissions policy (`vercel.json`)
- `src/middleware.ts` runs at the edge in front of the comment api: blocks scrapers, ai-training
  crawlers and scanners, and refuses methods other than get/head except writes to `/api/comments`.
  static pages are served by the cdn directly (they hold nothing private); routes of the old app
  now answer 404
- writes are same-origin only; bodies are capped at 8 kb
- see `SECURITY.md` for scope and reporting

## seo

static html, canonical urls, `sitemap-index.xml`, `rss.xml`, open graph and twitter cards,
`Organization` / `WebSite` / `BlogPosting` / `BreadcrumbList` json-ld, and a robots policy that
welcomes search engines and refuses ai-training crawlers. `seo/` holds the usel international seo
compiler and this site's spec (see `seo/README.md`).


## visual check

`npm run build && npm run visual` opens every page on a desktop and a phone under the real csp, with fixture data, and fails on any console error, csp violation or sideways scroll. screenshots land in `tests/visual/out`. ci runs it on every push.
