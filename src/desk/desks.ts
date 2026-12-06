/** The desks of the Global Desk, in navigation order: reading first (news, live video), then money, then who builds. */
export type Group = "overview" | "news" | "markets" | "countries" | "people" | "travel";

/** The five sections the desks sit in, plus the overview. One row on a wide screen, the bottom bar on a phone. */
export const GROUPS: { id: Group; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "globe" },
  { id: "news", label: "News", icon: "newspaper" },
  { id: "markets", label: "Markets", icon: "chart" },
  { id: "countries", label: "Countries", icon: "flag" },
  { id: "people", label: "People & power", icon: "landmark" },
  { id: "travel", label: "Travel", icon: "plane" },
];

/** Desks that carry the scrolling market ticker: the money desks, not the reading ones. */
export const TICKER = new Set(["/global", "/global/charts", "/global/crypto", "/global/banks", "/global/countries", "/global/wealth"]);

export const DESKS: { to: string; label: string; title: string; blurb: string; group: Group; end?: boolean; hidden?: boolean }[] = [
  { to: "/global", label: "Overview", end: true, title: "The world, live", blurb: "Markets, money, chains and headlines from every desk, on one glass page.", group: "overview" },
  { to: "/global/news", label: "World news", title: "Every country's news", blurb: "Any nation, straight from its own newsrooms. Choose the outlets you trust, then narrow to any state or city.", group: "news" },
  { to: "/global/live", label: "Livestreams", title: "Live news, everywhere", blurb: "Every newsroom broadcasting this minute, from worldwide networks to city stations. Watch any of them here.", group: "news" },
  { to: "/global/elections", label: "Elections", title: "Every nation's vote", blurb: "National elections and referendums around the world: voting today, coming up, just held, each with its date and its record.", group: "news" },
  { to: "/global/charts", label: "Charts", title: "Every market, marked", blurb: "Each country's stock index and currency over a year, with every jump and dump marked and what its own press was reporting that day.", group: "markets" },
  { to: "/global/country", label: "Country file", title: "One country, everything", blurb: "Any country's figures, markets and press in one place. Add a second country to see them side by side.", group: "countries" },
  { to: "/global/countries", label: "Economies", title: "Every economy", blurb: "GDP, growth, inflation, debt and jobs for every country the World Bank reports, with each nation's live headlines.", group: "countries" },
  { to: "/global/wealth", label: "Wealth", title: "The world's wealth", blurb: "Exactly how much equity and liquid money there is in the world and in every country, from the World Bank's own figures.", group: "countries" },
  { to: "/global/living", label: "Living", title: "Where life is cheap and safe", blurb: "Every country ranked by what life costs and how safe it is, measured the same way everywhere.", group: "countries" },
  { to: "/global/banks", label: "Banks", title: "Central banks & money", blurb: "Policy rates from the BIS, banking-system health from the World Bank, and the dollar against the world.", group: "markets" },
  { to: "/global/crypto", label: "Crypto", title: "Blockchains, live", blurb: "The top 100 assets, the largest wallets and how seldom they sell, Bitcoin's network in real time, DeFi value locked by chain and the stablecoin supply.", group: "markets" },
  { to: "/global/technology", label: "Technology", title: "Technology by nation", blurb: "What every country is building — AI, chips, space, quantum, biotech — and how much it spends on research.", group: "countries" },
  { to: "/global/travel", label: "Travel", title: "Fares, from the source", blurb: "What a flight, a coach or a cruise costs right now, quoted by the operators themselves, with every airline of every country a tap away.", group: "travel" },
  { to: "/global/founders", label: "Founders", title: "The founders' wire", blurb: "One hundred founders, each with a photograph, what their shares are worth, and the news on them, person by person.", group: "people" },
  { to: "/global/gov", label: "Gov sites", title: "Every government's sites", blurb: "Each nation's government domain, the sites and subdomains under it seen this month, and the pages each site says it changed last.", group: "people" },
  { to: "/global/infra", label: "Infra", title: "What the world stands on", blurb: "Each nation's government sites and best-known companies, followed to the networks that host them, the networks that carry those, the backbones at the end, and who owns every link.", group: "people" },
  { to: "/global/entity", label: "Entity", hidden: true, title: "One name, every link", blurb: "Everything the public record holds on one network or company: who runs it, who owns it, who it carries, who depends on it, and where each link leads next.", group: "people" },
  { to: "/global/agencies", label: "Agencies", title: "Agencies & laboratories", blurb: "Space agencies, science funders, national labs, and every nation\'s intelligence services and cyber agencies on the public record.", group: "people" },
];

/**
 * What each desk asks /api/feed the moment it opens (questions with no
 * reader-chosen part). The page lists them as preloads, so the browser
 * fetches them alongside the desk's code, not after it has run. Each string is
 * exactly the query the desk's own request will carry.
 */
export const FIRST: Record<string, string[]> = {
  "/global": ["src=pulse", "src=crypto", "src=fx", "src=chain", "src=stories"],
  "/global/live": ["src=streams"],
  "/global/elections": ["src=elections"],
  "/global/countries": ["src=macro"],
  "/global/wealth": ["src=wealth"],
  "/global/living": ["src=living"],
  "/global/banks": ["src=banks", "src=fx"],
  "/global/crypto": ["src=crypto", "src=chain", "src=defi"],
  "/global/technology": ["src=tech"],
  "/global/founders": ["src=founders"],
};
