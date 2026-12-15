# Sources: what each is, what the desk does with it, and what to check

This is a working checklist, not legal advice. Each row says how the desk uses a source today, what it already does to credit it, the fallback when it fails, and what the owner should confirm against the source's own terms before relying on it at scale. Links go to the source's own pages, where the terms live.

| Source | Used for | Credit on the desk | Fallback when it fails | To confirm |
| --- | --- | --- | --- | --- |
| Publishers' RSS/Atom feeds (BBC, Al Jazeera, NPR, DW, France 24, Guardian, NYT, CNBC, TechCrunch, …) | headlines, linked to the original | publisher named on every headline; the link goes to the publisher | the other 21 newsrooms on the world wire; last good answer for a day | each feed's terms for display of headlines and summaries (the desk shows titles only, never article text, except the reader view of public pages) |
| GDELT DOC API | per-country and per-person news search | "via the GDELT index" | the desk's own wires, searched locally | GDELT's terms of use and attribution request |
| World Bank Indicators API | economies, wealth, living, technology, country pages | "World Bank", with each figure's year | last good series kept 30 days | CC BY 4.0 for most indicators: attribution is given; check any indicator with a different licence |
| BIS data portal | policy rates, daily FX for currencies the ECB lacks | "Bank for International Settlements" | last good answer | BIS terms of use (attribution) |
| ECB reference rates | the dollar against the world | "European Central Bank" | last good answer | ECB reuse policy (attribution, no implied endorsement) |
| Yahoo Finance public chart feed and symbol search | stock indexes, commodities, marked days; share and coin prices for paper trading, in each exchange's currency, and the rates that turn them into dollars | "Yahoo Finance public chart feed" and "delayed" | **none for indexes yet** (stooq.com is a candidate; not verified from here) | **Highest risk.** Yahoo's terms restrict automated use and redistribution; exchanges license their own data. Consider a licensed feed or an index provider's own pages |
| Polymarket Gamma API, Kalshi trade API (market data), Manifold API | prediction odds on /global/predictions, matched to stories on Today, and the price of paper bets | venue named on every market, linked to the market itself; "odds are what people are betting, not what will happen" | the venues that answered; a failed venue keeps its last list for five minutes | **Check.** Each venue's terms for display of its market data. No keys are used; nothing is ever traded on a venue: every bet is play money in the reader's own browser. Kalshi and Polymarket are restricted in some countries, which is why the desk links out but never sends a reader to sign up |
| Coinbase Exchange (REST + WebSocket) | crypto prices, order books, live ticks | "Coinbase Exchange" | last good answer; ticker hides when the socket is down | Coinbase market-data terms for display |
| Bitcoin / Ethereum public nodes, mempool.space | blocks, fees, mempool | named on each panel | last good answer | mempool.space API fair-use limits |
| DefiLlama | value locked in DeFi | "DefiLlama" | last good answer | open API; attribution requested |
| Wikipedia (current events, electoral calendar) and Wikidata | elections, day records, outlet owners, airlines, entities | named, each row linked to its page | last good answer | CC BY-SA 4.0: attribution and share-alike for text; facts from Wikidata are CC0 |
| Wikimedia Commons | founders' photographs, relayed | "photograph: Wikimedia Commons ↗" on each | initials when a photo fails | each image's own licence and required credit line (check that the credit names the author where the licence requires it) |
| Forbes real-time billionaires list | the founders desk | "Forbes' real-time record" | last good answer | **Check.** Forbes' terms on reuse of its list |
| USGS earthquake feeds | the earth this week | "U.S. Geological Survey" | last good answer | public domain (U.S. government work) |
| Ryanair fare finder, FlixBus route data, cruise lines' searches | travel fares, each linked to the operator's booking page | operator named; "the final price is the operator's" | the other operators | **Check.** Each operator's terms on automated access; Ryanair has acted against fare scrapers before |
| Broadcasters' own HLS streams | livestreams on /watch | channel named, link to its own site | listed only while the stream answers | each broadcaster's terms for embedding or relaying its stream |
| Public certificate, crawl, DNS and routing records | government sites and infrastructure desks | named on the desks | last good snapshot in the blob store | each dataset's own terms |

## What would make the desk resilient to one takedown

1. **Charts**: add a second index source before relying on Yahoo at scale.
2. **Founders**: if Forbes objects, the desk can fall back to listed equity alone (public filings), which it already shows.
3. **Travel**: each operator stands alone; one leaving removes one mode, not the desk.
4. **Everything else** already has a second newsroom, a second institution or a long-lived last good answer.
