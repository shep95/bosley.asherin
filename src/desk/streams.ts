/**
 * News livestreams: newsrooms' own official YouTube channels, from global
 * networks down to city stations. Nothing here is assumed to be on air —
 * the server opens each channel's own /live page and lists a stream only
 * when YouTube says it is broadcasting now (see server/feed-sources.ts,
 * `streams`). A channel that isn't live, or no longer exists, simply
 * doesn't appear.
 */
export type Scope = "global" | "national" | "local";

export interface Channel {
  /** the channel's YouTube handle, without the @ */
  handle: string;
  name: string;
  iso2: string;
  scope: Scope;
  /** for city and state stations */
  place?: string;
  lang?: string;
}

const c = (handle: string, name: string, iso2: string, scope: Scope, place?: string, lang?: string): Channel => ({
  handle,
  name,
  iso2,
  scope,
  ...(place ? { place } : {}),
  ...(lang ? { lang } : {}),
});

export const CHANNELS: Channel[] = [
  // ---- networks that broadcast to the whole world
  c("aljazeeraenglish", "Al Jazeera English", "QA", "global"),
  c("AljazeeraChannel", "Al Jazeera Arabic", "QA", "global", undefined, "ar"),
  c("FRANCE24English", "France 24 English", "FR", "global"),
  c("FRANCE24", "France 24 Français", "FR", "global", undefined, "fr"),
  c("France24_ar", "France 24 Arabic", "FR", "global", undefined, "ar"),
  c("dwnews", "DW News", "DE", "global"),
  c("euronews", "Euronews", "FR", "global"),
  c("SkyNews", "Sky News", "GB", "global"),
  c("BloombergTelevision", "Bloomberg Television", "US", "global"),
  c("trtworld", "TRT World", "TR", "global"),
  c("channelnewsasia", "CNA", "SG", "global"),
  c("NHKWORLDJAPAN", "NHK World-Japan", "JP", "global"),
  c("WION", "WION", "IN", "global"),
  c("CGTNOfficial", "CGTN", "CN", "global"),
  c("africanews", "Africanews", "CG", "global"),
  c("i24NEWS_EN", "i24NEWS English", "IL", "global"),
  c("ArirangCoKrArirang", "Arirang News", "KR", "global"),
  c("abcnewsaustralia", "ABC News Australia", "AU", "global"),
  c("TaiwanPlus", "TaiwanPlus News", "TW", "global"),
  c("presstv", "Press TV", "IR", "global"),

  // ---- national newsrooms
  c("ABCNews", "ABC News", "US", "national"),
  c("NBCNews", "NBC News NOW", "US", "national"),
  c("CBSNews", "CBS News", "US", "national"),
  c("LiveNOWFOX", "LiveNOW from FOX", "US", "national"),
  c("ScrippsNews", "Scripps News", "US", "national"),
  c("CNBCtelevision", "CNBC", "US", "national"),
  c("YahooFinance", "Yahoo Finance", "US", "national"),
  c("NewsNation", "NewsNation", "US", "national"),
  c("GBNewsOnline", "GB News", "GB", "national"),
  c("CBCNews", "CBC News", "CA", "national"),
  c("GlobalNews", "Global News", "CA", "national"),
  c("SkyNewsAustralia", "Sky News Australia", "AU", "national"),
  c("9NewsAUS", "9 News Australia", "AU", "national"),
  c("1NewsNZ", "1News", "NZ", "national"),
  c("IndiaToday", "India Today", "IN", "national"),
  c("NDTV", "NDTV 24x7", "IN", "national"),
  c("aajtak", "Aaj Tak", "IN", "national", undefined, "hi"),
  c("ANNnewsCH", "ANN News", "JP", "national", undefined, "ja"),
  c("tbsnewsdig", "TBS NEWS DIG", "JP", "national", undefined, "ja"),
  c("ytnnews24", "YTN", "KR", "national", undefined, "ko"),
  c("TVBSNEWS01", "TVBS News", "TW", "national", undefined, "zh"),
  c("ebcCTime", "EBC News", "TW", "national", undefined, "zh"),
  c("tagesschau", "tagesschau", "DE", "national", undefined, "de"),
  c("welt", "WELT Nachrichtensender", "DE", "national", undefined, "de"),
  c("franceinfo", "franceinfo", "FR", "national", undefined, "fr"),
  c("BFMTV", "BFMTV", "FR", "national", undefined, "fr"),
  c("rtve", "RTVE 24h", "ES", "national", undefined, "es"),
  c("SkyTG24", "Sky TG24", "IT", "national", undefined, "it"),
  c("RaiNews", "RaiNews24", "IT", "national", undefined, "it"),
  c("cnnturk", "CNN Türk", "TR", "national", undefined, "tr"),
  c("UkrainianStreams", "Єдині новини", "UA", "national", undefined, "uk"),
  c("Espreso.TV", "Espreso TV", "UA", "national", undefined, "uk"),
  c("AlArabiya", "Al Arabiya", "AE", "national", undefined, "ar"),
  c("skynewsarabia", "Sky News Arabia", "AE", "national", undefined, "ar"),
  c("Kan11", "Kan 11", "IL", "national", undefined, "he"),
  c("ARYNewsOfficial", "ARY News", "PK", "national", undefined, "ur"),
  c("geonews", "Geo News", "PK", "national", undefined, "ur"),
  c("SomoyTVNews", "Somoy TV", "BD", "national", undefined, "bn"),
  c("ChannelsTelevision", "Channels Television", "NG", "national"),
  c("AriseNewsChannel", "Arise News", "NG", "national"),
  c("ntvkenya", "NTV Kenya", "KE", "national"),
  c("CitizenTVKenya", "Citizen TV", "KE", "national"),
  c("SABCDigitalNews", "SABC News", "ZA", "national"),
  c("eNCA", "eNCA", "ZA", "national"),
  c("JoyNewsOnTV", "JoyNews", "GH", "national"),
  c("CNNbrasil", "CNN Brasil", "BR", "national", undefined, "pt"),
  c("jornalismotvcultura", "TV Cultura", "BR", "national", undefined, "pt"),
  c("MilenioTV", "Milenio", "MX", "national", undefined, "es"),
  c("TN", "TN Todo Noticias", "AR", "national", undefined, "es"),
  c("NoticiasCaracol", "Noticias Caracol", "CO", "national", undefined, "es"),
  c("ABSCBNNews", "ABS-CBN News", "PH", "national"),
  c("gmanews", "GMA News", "PH", "national"),
  c("KompasTV", "Kompas TV", "ID", "national", undefined, "id"),
  c("thairath_tv", "Thairath TV", "TH", "national", undefined, "th"),
  c("VTV24", "VTV24", "VN", "national", undefined, "vi"),

  // ---- cities and states
  c("ABC7", "ABC7 Eyewitness News", "US", "local", "New York"),
  c("ABC7NY", "ABC7 New York", "US", "local", "New York"),
  c("PIX11News", "PIX11", "US", "local", "New York"),
  c("KTLA5", "KTLA 5", "US", "local", "Los Angeles"),
  c("ABC7LosAngeles", "ABC7 Los Angeles", "US", "local", "Los Angeles"),
  c("ABC7Chicago", "ABC7 Chicago", "US", "local", "Chicago"),
  c("NBCChicago", "NBC Chicago", "US", "local", "Chicago"),
  c("FOX26Houston", "FOX 26 Houston", "US", "local", "Houston, Texas"),
  c("KHOU11", "KHOU 11", "US", "local", "Houston, Texas"),
  c("WFAA", "WFAA", "US", "local", "Dallas, Texas"),
  c("FOX5DC", "FOX 5 DC", "US", "local", "Washington, D.C."),
  c("WPLGLocal10", "WPLG Local 10", "US", "local", "Miami, Florida"),
  c("FOX35Orlando", "FOX 35 Orlando", "US", "local", "Orlando, Florida"),
  c("KING5Seattle", "KING 5", "US", "local", "Seattle, Washington"),
  c("ABC7NewsBayArea", "ABC7 News Bay Area", "US", "local", "San Francisco, California"),
  c("FOX10Phoenix", "FOX 10 Phoenix", "US", "local", "Phoenix, Arizona"),
  c("9NEWS", "9NEWS", "US", "local", "Denver, Colorado"),
  c("11Alive", "11Alive", "US", "local", "Atlanta, Georgia"),
  c("WCVB", "WCVB Boston", "US", "local", "Boston, Massachusetts"),
  c("CP24", "CP24", "CA", "local", "Toronto, Ontario"),
  c("CTVNewsVancouver", "CTV News Vancouver", "CA", "local", "Vancouver, British Columbia"),
  c("7NEWSAustralia", "7NEWS", "AU", "local", "Sydney"),
  c("LBC", "LBC", "GB", "local", "London"),
];

export const SCOPES: { id: Scope; label: string }[] = [
  { id: "global", label: "Worldwide" },
  { id: "national", label: "National" },
  { id: "local", label: "City & state" },
];
