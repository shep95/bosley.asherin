// Fixture answers for /api/feed, used only by the visual check (run.cjs).
// Made-up test data: never shipped, never shown to a reader.



let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const walk = (n, start, vol) => { let v = start; return Array.from({ length: n }, () => (v *= 1 + (rnd() - 0.48) * vol)); };
const now = Date.now();
const iso = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();

const HEAD = [
  "US envoy reports very positive progress in Ukraine peace talks",
  "Central banks weigh the next move as inflation cools across major economies",
  "Chipmakers race to expand capacity as demand for AI accelerators climbs",
  "Leaders gather for climate finance talks with developing nations",
  "Bond markets steady after a week of volatile trading",
  "New satellite constellation completes first full orbit test",
  "Trade negotiators report progress on tariff framework",
  "Researchers unveil quantum processor with improved error correction",
  "Emerging market currencies firm against the dollar",
  "Parliament debates digital services bill",
  "Startup funding rebounds in the third quarter",
  "Energy ministers meet on grid investment plans",
  "Stablecoin issuers face new reserve disclosure rules",
];
const SRC = ["Reuters", "Financial Times", "Bloomberg", "AP News", "Nikkei Asia", "The Economist", "BBC", "Al Jazeera", "Le Monde", "DW"];
const news = (q) => ({ items: HEAD.map((t, i) => ({ title: t, url: `https://example.com/${i}?q=${encodeURIComponent(q)}`, source: SRC[i % SRC.length], published: iso(8 + i * 37) })), via: "BBC News · Al Jazeera · The Guardian · NPR · DW" });

const COINS = [["bitcoin","BTC","Bitcoin",97000],["ethereum","ETH","Ethereum",3600],["tether","USDT","Tether",1],["solana","SOL","Solana",210],["binancecoin","BNB","BNB",690],["ripple","XRP","XRP",2.3],["usd-coin","USDC","USDC",1],["dogecoin","DOGE","Dogecoin",0.38],["cardano","ADA","Cardano",1.02],["tron","TRX","TRON",0.21],["avalanche-2","AVAX","Avalanche",44],["chainlink","LINK","Chainlink",24],["toncoin","TON","Toncoin",6.1],["polkadot","DOT","Polkadot",8.4],["sui","SUI","Sui",3.9]];
const crypto = {
  venue: "Coinbase Exchange",
  totalVolume: 6.2e9,
  coins: Array.from({ length: 60 }, (_, i) => {
    const [id, sym, name, p] = COINS[i] ?? [`c${i}`, `C${i}`, `Coin ${i}`, 0.5 + rnd() * 20];
    const spark = i < 20 ? walk(56, p, 0.02) : [];
    const last = spark.length ? spark[55] : p;
    const open = last * (1 - (rnd() - 0.45) * 0.08);
    return { id: `${sym}-USD`, symbol: sym, name, rank: i + 1, price: last, open, high: last * 1.03, low: last * 0.96, volumeUsd: 2.2e9 / (i + 1) ** 1.3, stable: sym === "USDT" || sym === "USDC", h1: i < 20 ? (rnd() - 0.5) * 1.4 : null, h24: (last / open - 1) * 100, d7: spark.length ? (spark[55] / spark[0] - 1) * 100 : null, spark };
  }),
};
const chain = {
  supply: 19954409.38,
  eth: { height: 23912345, time: now / 1000 - 8, txs: 214, gasPriceGwei: 2.4, baseFeeGwei: 1.87, utilization: 0.53 },
  fees: { fastestFee: 14, halfHourFee: 11, hourFee: 8, economyFee: 4, minimumFee: 1 },
  mempool: { count: 48213, vsize: 3.1e7, total_fee: 0.9e8 },
  difficulty: { progressPercent: 62.4, difficultyChange: 2.31, remainingBlocks: 758, estimatedRetargetDate: now + 5e8 },
  hashrate: { current: 8.1e20, difficulty: 1.1e14, series: walk(30, 7.6e20, 0.02).map((v, i) => [now / 1000 - (30 - i) * 86400, v]) },
  blocks: Array.from({ length: 10 }, (_, i) => ({ height: 925410 - i, id: `b${i}`, time: now / 1000 - i * 560, txs: 3000 + Math.round(rnd() * 1800), size: 1.6e6, pool: ["Foundry USA", "AntPool", "ViaBTC", "F2Pool", "MARA Pool"][i % 5], fees: 1.2e7, medianFee: 6 })),
};
const defi = {
  totalTvl: 1.21e11,
  chains: [["Ethereum", 6.6e10, "ETH"], ["Solana", 1.0e10, "SOL"], ["BSC", 6.1e9, "BNB"], ["Tron", 6.0e9, "TRX"], ["Bitcoin", 5.8e9, "BTC"], ["Base", 4.2e9, null], ["Arbitrum", 3.0e9, "ARB"], ["Sui", 1.8e9, "SUI"], ["Avalanche", 1.6e9, "AVAX"], ["Hyperliquid", 1.5e9, "HYPE"]].map(([name, tvl, token]) => ({ name, tvl, token })),
  stablecoins: [{ name: "Tether", symbol: "USDT", supply: 1.6e11 }, { name: "USD Coin", symbol: "USDC", supply: 6.1e10 }],
  stableSupply: 2.4e11,
  history: walk(120, 9e10, 0.02).map((v, i) => [now / 1000 - (120 - i) * 3 * 86400, v]),
};
const FXC = { EUR: 0.94, GBP: 0.79, JPY: 151, CNY: 7.2, CHF: 0.88, CAD: 1.39, AUD: 1.53, INR: 84.4, BRL: 5.8, MXN: 20.2, KRW: 1390, ZAR: 18.1 };
const days = Array.from({ length: 80 }, (_, i) => new Date(now - (80 - i) * 86400000 * 1.5).toISOString().slice(0, 10));
const fx = { base: "USD", source: "European Central Bank", updated: new Date().toUTCString(), rates: FXC, series: Object.fromEntries(Object.entries(FXC).map(([k, v]) => [k, walk(80, v, 0.004).map((x, i) => [days[i], x])])) };

const CTRY = [["USA","US","United States","North America",29.2e12],["CHN","CN","China","East Asia & Pacific",18.7e12],["DEU","DE","Germany","Europe & Central Asia",4.7e12],["JPN","JP","Japan","East Asia & Pacific",4.0e12],["IND","IN","India","South Asia",3.9e12],["GBR","GB","United Kingdom","Europe & Central Asia",3.6e12],["FRA","FR","France","Europe & Central Asia",3.2e12],["ITA","IT","Italy","Europe & Central Asia",2.4e12],["CAN","CA","Canada","North America",2.2e12],["BRA","BR","Brazil","Latin America & Caribbean",2.2e12],["RUS","RU","Russia","Europe & Central Asia",2.1e12],["KOR","KR","South Korea","East Asia & Pacific",1.8e12],["AUS","AU","Australia","East Asia & Pacific",1.8e12],["MEX","MX","Mexico","Latin America & Caribbean",1.8e12],["ESP","ES","Spain","Europe & Central Asia",1.7e12],["IDN","ID","Indonesia","East Asia & Pacific",1.4e12],["SAU","SA","Saudi Arabia","Middle East & North Africa",1.1e12],["TUR","TR","Türkiye","Europe & Central Asia",1.3e12],["NLD","NL","Netherlands","Europe & Central Asia",1.2e12],["CHE","CH","Switzerland","Europe & Central Asia",0.94e12],["NGA","NG","Nigeria","Sub-Saharan Africa",0.25e12],["ZAF","ZA","South Africa","Sub-Saharan Africa",0.4e12],["EGY","EG","Egypt","Middle East & North Africa",0.39e12],["ARE","AE","United Arab Emirates","Middle East & North Africa",0.54e12],["ARG","AR","Argentina","Latin America & Caribbean",0.63e12],["NZL","NZ","New Zealand","East Asia & Pacific",0.25e12],["KEN","KE","Kenya","Sub-Saharan Africa",0.12e12],["SGP","SG","Singapore","East Asia & Pacific",0.55e12]];
const row = ([iso3, iso2, name, region, gdp], extra) => ({ iso3, iso2, name, region, income: "High income", capital: "Capital", gdp, gdpYear: "2025", ...extra });
const macro = CTRY.map((c) => row(c, { growth: rnd() * 6 - 0.5, perCapita: 2000 + rnd() * 80000, inflation: 1 + rnd() * 9, unemployment: 2 + rnd() * 10, debt: 30 + rnd() * 120, population: 5e6 + rnd() * 3e8, trade: 20 + rnd() * 120 }));
const tech = CTRY.map((c) => row(c, { rnd: 0.3 + rnd() * 4.5, researchers: 200 + rnd() * 8000, hightech: 5 + rnd() * 40, internet: 40 + rnd() * 59, patents: rnd() * 6e5, articles: rnd() * 7e5 }));
const banks = { table: CTRY.map((c) => row(c, { capital: 6 + rnd() * 8, npl: 0.5 + rnd() * 9, lending: 3 + rnd() * 12, realRate: rnd() * 6 - 1, reserves: rnd() * 1e12, credit: 30 + rnd() * 150, broadMoney: 40 + rnd() * 160 })), policy: ["US","XM","GB","JP","CN","IN","BR","CA","AU","KR","MX","ZA","CH","TR","SE","NZ"].map((a) => { const s = walk(13, 2 + rnd() * 8, 0.03); return { area: a, latest: s[12], period: "2026-11", yearAgo: s[0], series: s }; }) };

const FEEDS = { crypto, chain, defi, fx, macro, tech, banks };

module.exports = { news, FEEDS, iso };

const wealthRows = FEEDS.macro.map((r, i) => ({ ...r, equity: r.gdp * (0.4 + (i % 5) * 0.35), equityYear: "2024", broadPct: 60 + (i % 7) * 20, liquid: r.gdp * (0.6 + (i % 7) * 0.2), liquidYear: "2024", reserves: r.gdp * 0.08, population: r.population }));
FEEDS.wealth = { world: { equity: 124318765432109, equityYear: "2024", liquid: 152907654321098, liquidYear: "2024", reserves: 15873210987654, reservesYear: "2024", gdp: 111326370000000, population: 8142056000, source: "World Bank" }, table: wealthRows };
module.exports.outlets = (q) => ({ ...news(q), via: "own newsrooms", outlets: [{ id: "japantimes", ok: true, count: 30 }, { id: "kyodo", ok: true, count: 25 }, { id: "nikkei", ok: false, count: 0 }, { id: "japantoday", ok: true, count: 20 }] });
module.exports.FEEDS = FEEDS;
module.exports.counter = () => ({ via: "The Moscow Times · TASS · Meduza", read: 140, items: [
  { title: "Kremlin says Ukraine peace talks with US envoy were constructive but no breakthrough", url: "https://tass.com/x1", source: "TASS", published: iso(14), summary: "Presidential spokesman said the talks covered security guarantees and territorial questions, and that Moscow's positions remain unchanged." },
  { title: "Russian officials downplay hopes after Kushner's progress claims on Ukraine", url: "https://www.themoscowtimes.com/x2", source: "The Moscow Times", published: iso(52), summary: null },
] });
module.exports.streams = () => ({ checked: 83, total: 83, live: ["aje", "dwen", "f24en", "nhk", "trtworld", "cbs", "ndtv", "tagesschau", "cbsny", "cbsla", "arise", "rtve24"].map((id) => ({ id, u: 0 })) });
module.exports.chart = (kind) => { const bars = []; let c = kind === "fx" ? 151.2 : 38200; const d0 = Date.now() - 250 * 86400000; const moves = [];
  for (let i = 0; i < 250; i++) { let r = (rnd() - 0.48) * 0.012; if (i === 90) r = -0.047; if (i === 170) r = 0.036; if (i === 247) r = -0.031; const prev = c; c *= 1 + r; const t = new Date(d0 + i * 86400000).toISOString().slice(0, 10); bars.push([t, c]);
    if ([90, 170, 247].includes(i)) moves.push({ t, pct: r, sigmas: Math.abs(r) / 0.0035, gap: kind === "fx" ? null : r * 0.7, session: kind === "fx" ? null : r * 0.3, when: kind === "fx" ? "over the day" : "at the open", close: c, prev, stories: i === 247 ? [{ title: "Tokyo stocks slide as yen surges on rate-hike signal from the Bank of Japan", url: "https://www.japantimes.co.jp/x", source: "The Japan Times", published: iso(300) }, { title: "Exporters lead Nikkei lower after central bank comments", url: "https://asia.nikkei.com/y", source: "Nikkei Asia", published: iso(420) }] : [], note: i === 247 ? null : "Japan's own outlets' feeds no longer carry that day's stories." }); }
  return kind === "fx" ? { name: "JPY per US dollar", venue: "foreign exchange", symbol: null, currency: "JPY", code: "JPY", last: c, lastAt: iso(20), change: -0.004, yearChange: c / 151.2 - 1, session: null, timezone: null, source: "Bank for International Settlements, daily US dollar exchange rates", delayed: false, bars, moves, rule: "A day is marked when its move is at least twice the typical daily move of the thirty trading days before it.", note: "A rising line means the currency is weakening against the dollar." }
   : { name: "Nikkei 225", venue: "Tokyo", symbol: "^N225", currency: "JPY", last: c, lastAt: iso(20), change: -0.031, yearChange: c / 38200 - 1, session: { open: new Date(Date.now() - 3600000).toISOString(), close: new Date(Date.now() + 7200000).toISOString() }, timezone: "Asia/Tokyo", source: "Yahoo Finance public chart feed", delayed: true, opened: { t: bars[bars.length-1][0], gap: -0.0217 }, bars, moves, rule: "A day is marked when its move is at least twice the typical daily move of the thirty trading days before it." }; };
module.exports.living = () => ["ID:Indonesia:0.29:0.3", "TJ:Tajikistan:0.28:0.9", "SN:Senegal:0.36:0.3", "JP:Japan:0.65:0.2", "US:United States:1:5.8", "CH:Switzerland:1.12:0.5", "BR:Brazil:0.42:20.6", "NG:Nigeria:0.13:21.7", "DE:Germany:0.82:0.8", "IN:India:0.23:2.8", "MX:Mexico:0.52:24.9", "GB:United Kingdom:0.88:1.0", "FR:France:0.8:1.3", "ZA:South Africa:0.4:45.0", "AU:Australia:0.95:0.8", "CA:Canada:0.86:2.3"].map((r) => { const [iso2, name, p, h] = r.split(":"); return { iso3: iso2 + "X", iso2, name, region: "World", income: "", capital: "", priceLevel: Number(p), priceLevelYear: "2025", homicides: Number(h), homicidesYear: "2023", incomePpp: 20000, inflation: 3.1, population: 1e7 }; });
module.exports.pulse = () => ({ read: 212, outlets: 24, countries: [["US", 41], ["UA", 22], ["RU", 19], ["CN", 17], ["IL", 12], ["JP", 9], ["IN", 8], ["GB", 7], ["FR", 6], ["BR", 5], ["NG", 4], ["DE", 4]].map(([iso2, count], i) => ({ iso2, count, top: [{ title: news("x").items[i % 8].title, url: "https://example.org/p" + i, source: news("x").items[i % 8].source, published: iso(30 * (i + 1)) }] })), markets: [{ name: "the S&P 500", last: 6800, change: 0.0131, day: "2026-12-01" }, { name: "Tokyo's Nikkei", last: 60632, change: 0.0046, day: "2026-12-02" }, { name: "gold", last: 4100, change: -0.0072, day: "2026-12-01" }, { name: "Brent crude", last: 71.2, change: -0.021, day: "2026-12-01" }] });
module.exports.dayrecord = () => ({ date: "2026-06-25", read: [], items: [{ text: "The Bank of Japan signals a faster pace of rate rises, sending the yen sharply higher.", url: "https://example.org/r1", source: "Nikkei Asia", day: "2026-06-25", why: "names Japan" }], source: "Wikipedia, Portal:Current events", page: "https://en.wikipedia.org/wiki/Portal:Current_events" });
module.exports.founders = () => ({ source: "Forbes real-time list (self-made), photographs from Wikimedia Commons", people: [["Elon Musk", "Tesla, SpaceX", "US", 892e9, 820e9], ["Larry Ellison", "Oracle", "US", 410e9, 395e9], ["Jensen Huang", "Nvidia", "US", 180e9, 176e9], ["Zhang Yiming", "TikTok", "CN", 70e9, null], ["Asher Newton", "Aureon", "IN", 32.2e9, 32.2e9], ["Mukesh Ambani", "Diversified", "IN", 110e9, 96e9]].sort((a, b) => b[3] - a[3]).map(([name, company, iso2, worth, equity], i) => ({ id: name.toLowerCase().replace(/ /g, "-"), name, company, iso2, sector: i % 2 ? "Technology" : "Automotive", worth, equity, other: name === "Asher Newton" ? null : worth * 0.05, liquid: null, holdings: equity && name !== "Asher Newton" ? [{ company: company.split(",")[0], ticker: "XXXX", value: equity }] : [], rank: i + 1, basis: name === "Asher Newton" ? "stated" : "forbes", photo: name === "Asher Newton", ...(name === "Asher Newton" ? { picture: "/faces/asher-newton.webp" } : {}), credit: null })) });
module.exports.elections = () => { const d = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10); const e = (n, country, iso2, what) => ({ date: n == null ? null : d(n), month: n == null ? null : "December", year: 2026, country, iso2, what, url: "https://en.wikipedia.org/wiki/x" }); return { years: [2026, 2027], source: "Wikipedia, national electoral calendars", elections: [e(-20, "Chile", "CL", "President (2nd round)"), e(-6, "Honduras", "HN", "President and Congress"), e(0, "Ghana", "GH", "President and Parliament"), e(4, "Romania", "RO", "Parliament"), e(12, "Kyrgyzstan", "KG", "President"), e(45, "Nigeria", "NG", "President, Senate and House of Representatives"), e(66, "Fiji", "FJ", "Parliament"), e(null, "Haiti", "HT", "President and Parliament")] }; };

module.exports.stories = () => ({ read: 412, newsrooms: 22, stories: [0, 1, 2, 3].map((k) => ({ title: news("x").items[k].title, about: [["UA", "RU"], ["JP"], ["BR", "US"], ["NG"]][k], regions: 4 - (k % 3), tellings: [["Premium Times", "NG", "Africa"], ["The Hindu", "IN", "Asia"], ["Buenos Aires Times", "AR", "Americas"], ["Deutsche Welle", "DE", "Europe"], ["Al Jazeera", "QA", "Middle East"]].slice(0, 5 - k % 2).map(([source, iso2, region], j) => ({ title: news("x").items[(k + j) % 8].title, url: "https://example.org/s" + k + "-" + j, source, iso2, region, published: iso(20 * (j + 1)) })) })) });

module.exports.travel = (kind) => {
  if (kind === "airports") return { source: "Ryanair", airports: [["DUB", "Dublin", "IE"], ["STN", "London Stansted", "GB"], ["BGY", "Milan Bergamo", "IT"], ["NRT", "Tokyo Narita", "JP"]].map(([code, name, iso2]) => ({ code, name, iso2 })) };
  if (kind === "flights") return { from: "DUB", currency: "EUR", window: ["2026-12-03", "2027-01-02"], source: "Ryanair", fares: [["Lanzarote", "ACE", "Spain", "ES", 22.99], ["London Stansted", "STN", "United Kingdom", "GB", 14.99], ["Kraków", "KRK", "Poland", "PL", 19.99], ["Marrakesh", "RAK", "Morocco", "MA", 31.5], ["Milan Bergamo", "BGY", "Italy", "IT", 24.2]].map(([to, code, country, iso2, price]) => ({ to, code, country, iso2, price, currency: "EUR", date: "2026-12-11T15:55:00", flight: "FR7124", url: "https://example.org/f" + code })) };
  if (kind === "cities") return { source: "FlixBus", cities: [{ id: "40d8f682-8646-11e6-9066-549f350fcb0c", name: "Berlin", iso2: "DE" }] };
  if (kind === "coaches") return { from: "x", source: "FlixBus", routes: [["Paris", "FR", 735, 45.87, 58.38], ["Prague", "CZ", 255, 12.99, 19.4], ["Hamburg", "DE", 190, 8.99, 14.2], ["Warsaw", "PL", 420, 17.99, 26], ["Vienna", "AT", 540, 24.99, 39.1]].map(([to, iso2, minutes, min, usual], k) => ({ to, id: "c" + k, iso2, minutes, min, usual, max: usual * 1.6, currency: "EUR", by: k === 2 ? ["bus", "flixtrain"] : ["bus"], url: "https://example.org/c" + k })) };
  if (kind === "cruises") return { lines: ["Carnival", "Norwegian"], source: "Carnival's and Norwegian Cruise Line's own sailing searches; lead-in fare per person, two sharing, taxes and fees extra", sailings: [["Carnival", "4-Day Eastern Caribbean from Miami, FL", "Miami, FL", "Eastern Caribbean", 4, "Carnival Conquest", 173, "2028-09-04"], ["Norwegian", "4-Day Bahamas Round-Trip Miami: Great Stirrup Cay & Nassau", "Miami, Florida", "Bahamas", 4, "Norwegian Joy", 259, null], ["Norwegian", "7-Day Greek Isles Round-Trip Athens", "Athens (Piraeus), Greece", "Europe", 7, "Norwegian Viva", 649, null], ["Carnival", "7-Day Alaska from Seattle, WA", "Seattle, WA", "Alaska", 7, "Carnival Luminosa", 489, "2027-06-12"]].map(([line, title, from, region, nights, ship, price, sails]) => ({ line, title, from, region, nights, ship, price, currency: "USD", sails, url: "https://example.org/s" })) };
  return { source: "Wikidata", airlines: [["Aer Lingus", "EI", "https://www.aerlingus.com/"], ["Ryanair", "FR", "https://www.ryanair.com/"]].map(([name, iata, url]) => ({ name, iata, url })) };
};

module.exports.whales = () => ({ prices: { BTC: 59716, ETH: 1659 }, watched: 21, source: "Blockstream, mempool.space, a public Ethereum node; Coinbase Exchange", wallets: [["BTC", "34xp4vRoCGJym3xR7yCVPFHoCNxv4Twseo", "Binance cold wallet", "exchange reserve", 248597, 1.2e6, 0.21, 842, "sends often"], ["BTC", "1FeexV6bAHb8ybZjqQMjJrcCrHGW9sb6uF", "Mt. Gox theft, 2011", "coins taken from the exchange in March 2011 and not moved since", 79957, 79957, 1, 0, "never sent"], ["ETH", "0x00000000219ab540356cBB839Cbe05303d7705Fa", "Beacon deposit contract", "Ether staked to secure the network", 61e6, null, null, 0, "never sent"], ["BTC", "1LdRcdxfbSnmCYYNdeYpUnztiYzVfBEQeC", null, "funded in 2014", 53880, 53881, 0.9999, 2, "rarely sends"], ["ETH", "0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe", "Ethereum Foundation", "the foundation's treasury", 212000, null, null, 1310, "sends often"]].map(([chain, address, who, note, balance, received, kept, sends, habit], i) => ({ chain, address, who, note, balance, usd: balance * (chain === "BTC" ? 59716 : 1659), received, kept, sends, moving: i === 0, habit, explorer: "https://mempool.space/address/" + address })) });
module.exports.govSites = () => ({ suffix: "gov.ng", assumed: false, main: [], total: 991, source: "urlscan.io public scans, last 30 days: sites someone has scanned, not every site that exists", hosts: ["nimc", "cbn", "firs", "immigration", "nafdac", "ncc", "customs", "statehouse", "budgetoffice", "nbs", "efcc", "ncdc"].map((n, i) => ({ host: n + ".gov.ng", title: "Official site of " + n.toUpperCase(), last: new Date(Date.now() - (i + 1) * 3.1e6).toISOString(), pages: (i % 4) + 1, server: i % 2 ? "nginx" : "cloudflare", hostedIn: i % 3 ? "NG" : "US", newCert: i === 2 })), pages: ["nimc", "cbn", "firs", "immigration", "nafdac", "ncc", "customs", "statehouse"].map((n, i) => ({ url: "https://" + n + ".gov.ng/news/notice-" + (i + 1), host: n + ".gov.ng", title: "Public notice " + (i + 1) + " from " + n.toUpperCase(), seen: new Date(Date.now() - (i + 1) * 2.2e6).toISOString() })) });
module.exports.govPages = (host) => ({ host, from: "/sitemap.xml", dated: true, note: null, pages: ["press-releases/quarterly-report", "services/apply", "about/leadership", "news/public-notice", "tenders/open", "contact"].map((p, i) => ({ url: "https://" + host + "/" + p, changed: new Date(Date.now() - (i + 1) * 5.4e6).toISOString() })) });
module.exports.article = (u) => ({ url: u, site: "Example Times", title: "A headline, read without leaving the desk", byline: "A. Reporter", published: new Date(Date.now() - 36e5).toISOString(), words: 240, blocks: [{ t: "p", text: "The first paragraph of the story, as its publisher wrote it. ".repeat(4) }, { t: "h", text: "What happened next" }, { t: "p", text: "A second paragraph that carries the detail. ".repeat(5) }, { t: "q", text: "A quoted line from someone in the story." }, { t: "p", text: "And the closing paragraph. ".repeat(6) }] });
