# How Bosley fits together

Bosley is a static Astro site with a handful of serverless functions in front of public sources. There is no database: posts are markdown in git, comments are one JSON file each in Vercel Blob, and the desk's short memory (daily counts, hourly source checks) is a few small aggregate files in the same Blob store.

```mermaid
flowchart LR
  subgraph Browser
    P[Static pages<br/>Astro HTML + CSS] --> M[Desk app<br/>React, src/desk/mount.tsx]
    M -->|useFeed| Q[(react-query<br/>+ session cache)]
    M -.->|pins, watchlists,<br/>last visit| LS[(localStorage<br/>this device only)]
  end

  subgraph Vercel
    EDGE[Middleware<br/>src/middleware.ts<br/>UA, scanners, framing] --> F
    CDN[(CDN cache<br/>per source TTL,<br/>stale-while-revalidate)] --> F
    F["/api/feed<br/>one relay, src/pages/api/feed.ts"] --> MEMO[(in-memory answers<br/>last good for 24 h)]
    F --> S[src/desk/server/*<br/>feed-sources, markets,<br/>people, travel, watch, infra]
    V1["/api/v1/:source<br/>public, CORS, 60/min"] --> F
    RSS["/briefing.xml"] --> S
    C["/api/comments, /api/challenge"] --> BLOB[(Vercel Blob)]
    S -->|history.ts:<br/>daily pulse, stories,<br/>hourly health| BLOB
  end

  subgraph Sources [Public sources, no keys]
    S --> N[Publishers' RSS/Atom<br/>world, business, tech, crypto wires]
    S --> G[GDELT index]
    S --> W[World Bank, BIS, ECB]
    S --> X[Coinbase, Bitcoin/Ethereum nodes,<br/>mempool.space, DefiLlama]
    S --> Y[Yahoo public chart feed]
    S --> K[Wikipedia, Wikidata, Forbes list]
    S --> U[USGS earthquakes]
    S --> T[Ryanair, FlixBus, cruise lines]
  end

  Q -->|GET /api/feed?src=…| CDN
```

## The rules that hold it together

1. **One list of sources.** `src/desk/sources.ts` declares every source with its server TTL and browser poll; adding a source there is what makes it exist on both sides.
2. **Never an open proxy.** The relay only fetches URLs written in the server code; reader input selects among them (a country code, a wire name), never supplies an address. `read` and `gov?host=` validate hosts first.
3. **Fail to the last good answer.** A failing upstream serves its last good answer for up to a day, marked `stale`; an empty answer counts as a failure (World Bank series, `wbTable`). "No answer by nature" (the dollar's own dollar rate) is a `NoData` 404, cached briefly and never retried.
4. **Strict CSP.** `script-src 'self'`, `style-src 'self'`: no inline scripts or style attributes in HTML. React sets styles through the CSSOM, which the CSP allows.
5. **Nothing about readers.** No cookies, analytics scripts or request logs. Rate limits hash the address with a per-process salt in memory. The page counter (`/api/hit`) stores one number per desk per day.

## Where to look

| You want to… | Start in |
| --- | --- |
| add a source | `src/desk/sources.ts`, then a loader in `src/desk/server/`, then a `case` in `src/pages/api/feed.ts` |
| add a desk | `src/desk/desks.ts` (its section and blurb), `src/desk/pages/<Desk>.tsx`, `LOADERS` in `src/desk/GlobalApp.tsx` |
| change the look | tokens in `src/styles/global.css`, desk styles in `src/desk/srf.css` and `src/desk/desk.css`; `tests/contrast.test.ts` keeps every text token readable |
| check a change | `npm run check` (images, types, tests, build), then `npm run visual` (every page under the real CSP, desktop and phone) |
| check the live sources | `npx vitest run --config vitest.live.config.ts` (also runs nightly) |
