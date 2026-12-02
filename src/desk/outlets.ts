/**
 * Every nation's own newsrooms: the outlets published in that country, read
 * from their own rss/atom feeds. Readers choose which outlets they follow;
 * the server reads only those. A nation without catalogued outlets falls back
 * to every feed the desk reads, filtered to stories that name it.
 *
 * Feeds that stop answering are found by /api/feed?src=pubcheck and pruned.
 */
export interface Outlet {
  id: string;
  name: string;
  url: string;
  lang?: string; // when not English
}

const o = (id: string, name: string, url: string, lang?: string): Outlet => (lang ? { id, name, url, lang } : { id, name, url });

export const OUTLETS: Record<string, Outlet[]> = {
  US: [
    o("npr", "NPR", "https://feeds.npr.org/1001/rss.xml"),
    o("nyt", "The New York Times", "https://rss.nytimes.com/services/xml/rss/nyt/US.xml"),
    o("pbs", "PBS NewsHour", "https://www.pbs.org/newshour/feeds/rss/headlines"),
    o("cbs", "CBS News", "https://www.cbsnews.com/latest/rss/main"),
    o("abc", "ABC News", "https://abcnews.go.com/abcnews/topstories"),
    o("fox", "Fox News", "https://moxie.foxnews.com/google-publisher/latest.xml"),
    o("cnbc", "CNBC", "https://www.cnbc.com/id/100003114/device/rss/rss.html"),
    o("politico", "Politico", "https://rss.politico.com/politics-news.xml"),
    o("hill", "The Hill", "https://thehill.com/news/feed/"),
  ],
  GB: [
    o("bbc", "BBC News", "https://feeds.bbci.co.uk/news/uk/rss.xml"),
    o("guardian", "The Guardian", "https://www.theguardian.com/uk-news/rss"),
    o("sky", "Sky News", "https://feeds.skynews.com/feeds/rss/home.xml"),
    o("independent", "The Independent", "https://www.independent.co.uk/news/uk/rss"),
    o("telegraph", "The Telegraph", "https://www.telegraph.co.uk/rss.xml"),
  ],
  CA: [
    o("cbc", "CBC News", "https://www.cbc.ca/webfeed/rss/rss-topstories"),
    o("global", "Global News", "https://globalnews.ca/feed/"),
    o("ctv", "CTV News", "https://www.ctvnews.ca/rss/ctvnews-ca-top-stories-public-rss-1.822009"),
  ],
  AU: [
    o("abcau", "ABC Australia", "https://www.abc.net.au/news/feed/51120/rss.xml"),
    o("guardianau", "Guardian Australia", "https://www.theguardian.com/australia-news/rss"),
    o("sbs", "SBS News", "https://www.sbs.com.au/news/feed"),
    o("smh", "The Sydney Morning Herald", "https://www.smh.com.au/rss/feed.xml"),
  ],
  NZ: [
    o("rnz", "RNZ", "https://www.rnz.co.nz/rss/national.xml"),
    o("stuff", "Stuff", "https://www.stuff.co.nz/rss"),
  ],
  IE: [
    o("rte", "RTÉ News", "https://www.rte.ie/feeds/rss/?index=/news/"),
    o("journalie", "TheJournal.ie", "https://www.thejournal.ie/feed/"),
  ],
  IN: [
    o("hindu", "The Hindu", "https://www.thehindu.com/news/national/feeder/default.rss"),
    o("toi", "The Times of India", "https://timesofindia.indiatimes.com/rssfeedstopstories.cms"),
    o("ndtv", "NDTV", "https://feeds.feedburner.com/ndtvnews-top-stories"),
    o("express", "The Indian Express", "https://indianexpress.com/feed/"),
    o("ht", "Hindustan Times", "https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml"),
  ],
  PK: [
    o("dawn", "Dawn", "https://www.dawn.com/feeds/home"),
    o("tribune", "The Express Tribune", "https://tribune.com.pk/feed/home"),
  ],
  BD: [o("dailystar", "The Daily Star", "https://www.thedailystar.net/frontpage/rss.xml")],
  JP: [
    o("japantimes", "The Japan Times", "https://www.japantimes.co.jp/feed/"),
    o("kyodo", "Kyodo News", "https://english.kyodonews.net/rss/all.xml"),
    o("nikkei", "Nikkei Asia", "https://asia.nikkei.com/rss/feed/nar"),
    o("japantoday", "Japan Today", "https://japantoday.com/feed"),
  ],
  KR: [
    o("yonhap", "Yonhap", "https://en.yna.co.kr/RSS/news.xml"),
    o("koreatimes", "The Korea Times", "https://feed.koreatimes.co.kr/k/allnews.xml"),
  ],
  CN: [
    o("scmpchina", "South China Morning Post", "https://www.scmp.com/rss/4/feed"),
    o("cgtn", "CGTN", "https://www.cgtn.com/subscribe/rss/section/china.xml"),
    o("chinadaily", "China Daily", "https://www.chinadaily.com.cn/rss/china_rss.xml"),
    o("globaltimes", "Global Times", "https://www.globaltimes.cn/rss/outbrain.xml"),
  ],
  HK: [
    o("scmphk", "South China Morning Post", "https://www.scmp.com/rss/2/feed"),
    o("hkfp", "Hong Kong Free Press", "https://hongkongfp.com/feed/"),
  ],
  TW: [
    o("taipeitimes", "Taipei Times", "https://www.taipeitimes.com/xml/index.rss"),
    o("focustaiwan", "Focus Taiwan", "https://focustaiwan.tw/rss/aall.xml"),
  ],
  SG: [
    o("straits", "The Straits Times", "https://www.straitstimes.com/news/singapore/rss.xml"),
    o("cna", "CNA", "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml"),
  ],
  MY: [
    o("malaymail", "Malay Mail", "https://www.malaymail.com/feed/rss/malaysia"),
    o("fmt", "Free Malaysia Today", "https://www.freemalaysiatoday.com/feed/"),
    o("thestar", "The Star", "https://www.thestar.com.my/rss/News/Nation"),
  ],
  ID: [o("antara", "Antara", "https://en.antaranews.com/rss/news.xml")],
  PH: [
    o("inquirer", "Inquirer", "https://www.inquirer.net/fullfeed"),
    o("rappler", "Rappler", "https://www.rappler.com/feed/"),
    o("philstar", "The Philippine Star", "https://www.philstar.com/rss/headlines"),
  ],
  TH: [
    o("bangkokpost", "Bangkok Post", "https://www.bangkokpost.com/rss/data/topstories.xml"),
    o("thaipbs", "Thai PBS World", "https://www.thaipbsworld.com/feed/"),
  ],
  VN: [o("vnexpress", "VnExpress International", "https://e.vnexpress.net/rss/news.rss")],
  DE: [
    o("dwde", "DW", "https://rss.dw.com/rdf/rss-en-ger"),
    o("spiegel", "Der Spiegel International", "https://www.spiegel.de/international/index.rss"),
    o("thelocalde", "The Local Germany", "https://www.thelocal.de/feeds/rss.php"),
    o("tagesschau", "Tagesschau", "https://www.tagesschau.de/xml/rss2/", "de"),
  ],
  FR: [
    o("f24fr", "France 24", "https://www.france24.com/en/france/rss"),
    o("rfi", "RFI", "https://www.rfi.fr/en/rss"),
    o("thelocalfr", "The Local France", "https://www.thelocal.fr/feeds/rss.php"),
    o("lemonde", "Le Monde", "https://www.lemonde.fr/rss/une.xml", "fr"),
  ],
  ES: [
    o("elpais", "El País English", "https://feeds.elpais.com/mrss-s/pages/ep/site/english.elpais.com/portada"),
    o("thelocales", "The Local Spain", "https://www.thelocal.es/feeds/rss.php"),
  ],
  IT: [
    o("ansa", "ANSA English", "https://www.ansa.it/english/news/english_nr_rss.xml"),
    o("thelocalit", "The Local Italy", "https://www.thelocal.it/feeds/rss.php"),
  ],
  NL: [
    o("nltimes", "NL Times", "https://nltimes.nl/rss"),
    o("dutchnews", "DutchNews.nl", "https://www.dutchnews.nl/feed/"),
  ],
  BE: [o("brusselstimes", "The Brussels Times", "https://www.brusselstimes.com/feed")],
  CH: [o("thelocalch", "The Local Switzerland", "https://www.thelocal.ch/feeds/rss.php")],
  AT: [o("thelocalat", "The Local Austria", "https://www.thelocal.at/feeds/rss.php")],
  SE: [o("thelocalse", "The Local Sweden", "https://www.thelocal.se/feeds/rss.php")],
  NO: [o("thelocalno", "The Local Norway", "https://www.thelocal.no/feeds/rss.php")],
  DK: [o("thelocaldk", "The Local Denmark", "https://www.thelocal.dk/feeds/rss.php")],
  PL: [o("notesfrompoland", "Notes from Poland", "https://notesfrompoland.com/feed/")],
  UA: [
    o("kyivindependent", "The Kyiv Independent", "https://kyivindependent.com/rss/"),
    o("ukrinform", "Ukrinform", "https://www.ukrinform.net/rss/block-lastnews"),
  ],
  RU: [
    o("moscowtimes", "The Moscow Times", "https://www.themoscowtimes.com/rss/news"),
    o("tass", "TASS", "https://tass.com/rss/v2.xml"),
    o("meduza", "Meduza", "https://meduza.io/rss/en/all"),
  ],
  TR: [
    o("hurriyet", "Hürriyet Daily News", "https://www.hurriyetdailynews.com/rss"),
    o("turkishminute", "Turkish Minute", "https://www.turkishminute.com/feed/"),
  ],
  GR: [o("greekreporter", "Greek Reporter", "https://greekreporter.com/feed/")],
  PT: [o("portugalresident", "Portugal Resident", "https://www.portugalresident.com/feed/")],
  HU: [
    o("hungarytoday", "Hungary Today", "https://hungarytoday.hu/feed/"),
    o("dailynewshungary", "Daily News Hungary", "https://dailynewshungary.com/feed/"),
  ],
  IL: [
    o("toi-il", "The Times of Israel", "https://www.timesofisrael.com/feed/"),
    o("jpost", "The Jerusalem Post", "https://www.jpost.com/rss/rssfeedsfrontpage.aspx"),
  ],
  AE: [o("thenational", "The National", "https://www.thenationalnews.com/arc/outboundfeeds/rss/?outputType=xml")],
  SA: [o("arabnews", "Arab News", "https://www.arabnews.com/cat/1/rss.xml")],
  QA: [o("aljazeera", "Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml")],
  IR: [o("tehrantimes", "Tehran Times", "https://www.tehrantimes.com/rss")],
  IQ: [o("kurdistan24", "Kurdistan24", "https://www.kurdistan24.net/en/rss")],
  LB: [o("naharnet", "Naharnet", "https://www.naharnet.com/stories/en/rss")],
  EG: [
    o("ahram", "Ahram Online", "https://english.ahram.org.eg/rss/"),
    o("egyptindependent", "Egypt Independent", "https://egyptindependent.com/feed/"),
  ],
  NG: [
    o("premiumtimes", "Premium Times", "https://www.premiumtimesng.com/feed"),
    o("punch", "Punch", "https://punchng.com/feed/"),
    o("vanguard", "Vanguard", "https://www.vanguardngr.com/feed/"),
    o("guardianng", "The Guardian Nigeria", "https://guardian.ng/feed/"),
  ],
  KE: [
    o("capitalfm", "Capital FM", "https://www.capitalfm.co.ke/news/feed/"),
    o("standard", "The Standard", "https://www.standardmedia.co.ke/rss/headlines.php"),
  ],
  ZA: [
    o("news24", "News24", "https://feeds.news24.com/articles/news24/TopStories/rss"),
    o("dailymaverick", "Daily Maverick", "https://www.dailymaverick.co.za/dmrss/"),
    o("mg", "Mail & Guardian", "https://mg.co.za/feed/"),
  ],
  GH: [
    o("myjoyonline", "MyJoyOnline", "https://www.myjoyonline.com/feed/"),
    o("citinewsroom", "Citi Newsroom", "https://citinewsroom.com/feed/"),
  ],
  ET: [o("addisstandard", "Addis Standard", "https://addisstandard.com/feed/")],
  UG: [o("chimpreports", "ChimpReports", "https://chimpreports.com/feed/")],
  ZW: [
    o("newzimbabwe", "NewZimbabwe", "https://www.newzimbabwe.com/feed/"),
    o("herald", "The Herald", "https://www.herald.co.zw/feed/"),
  ],
  MA: [
    o("mwn", "Morocco World News", "https://www.moroccoworldnews.com/feed/"),
    o("hespress", "Hespress English", "https://en.hespress.com/feed"),
  ],
  BR: [
    o("riotimes", "The Rio Times", "https://www.riotimesonline.com/feed/"),
    o("g1", "g1", "https://g1.globo.com/rss/g1/", "pt"),
    o("folha", "Folha de S.Paulo", "https://feeds.folha.uol.com.br/emcimadahora/rss091.xml", "pt"),
  ],
  MX: [o("mexiconewsdaily", "Mexico News Daily", "https://mexiconewsdaily.com/feed/")],
  AR: [o("batimes", "Buenos Aires Times", "https://www.batimes.com.ar/feed")],
  CO: [o("colombiaone", "Colombia One", "https://colombiaone.com/feed/")],
  VE: [o("caracaschronicles", "Caracas Chronicles", "https://www.caracaschronicles.com/feed/")],
  CU: [o("havanatimes", "Havana Times", "https://havanatimes.org/feed/")],
  JM: [
    o("gleaner", "The Gleaner", "https://jamaica-gleaner.com/feed/rss.xml"),
    o("observer", "Jamaica Observer", "https://www.jamaicaobserver.com/feed/"),
  ],
};

/** States, provinces and home nations, for the "narrow to a place" picker. Any city can be typed. */
export const SUBDIVISIONS: Record<string, string[]> = {
  US: ["Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming", "Washington, D.C.", "New York City", "Los Angeles", "Chicago", "Houston"],
  CA: ["Alberta", "British Columbia", "Manitoba", "New Brunswick", "Newfoundland and Labrador", "Nova Scotia", "Ontario", "Prince Edward Island", "Quebec", "Saskatchewan", "Yukon", "Northwest Territories", "Nunavut"],
  AU: ["New South Wales", "Victoria", "Queensland", "Western Australia", "South Australia", "Tasmania", "Northern Territory", "Australian Capital Territory"],
  GB: ["England", "Scotland", "Wales", "Northern Ireland", "London", "Manchester", "Birmingham", "Glasgow", "Edinburgh", "Cardiff", "Belfast"],
  IN: ["Andhra Pradesh", "Assam", "Bihar", "Delhi", "Goa", "Gujarat", "Haryana", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab", "Rajasthan", "Tamil Nadu", "Telangana", "Uttar Pradesh", "West Bengal", "Jammu and Kashmir", "Mumbai", "Bengaluru", "Chennai", "Kolkata", "Hyderabad"],
  DE: ["Bavaria", "Berlin", "Hamburg", "Hesse", "Saxony", "North Rhine-Westphalia", "Baden-Württemberg", "Lower Saxony", "Munich", "Frankfurt", "Cologne"],
  BR: ["São Paulo", "Rio de Janeiro", "Minas Gerais", "Bahia", "Brasília", "Rio Grande do Sul", "Paraná", "Pernambuco", "Amazonas"],
  MX: ["Mexico City", "Jalisco", "Nuevo León", "Baja California", "Chihuahua", "Sinaloa", "Guerrero", "Oaxaca", "Yucatán", "Quintana Roo"],
  NG: ["Lagos", "Abuja", "Kano", "Rivers", "Oyo", "Kaduna", "Borno", "Enugu", "Anambra"],
  JP: ["Tokyo", "Osaka", "Kyoto", "Hokkaido", "Okinawa", "Fukuoka", "Nagoya", "Yokohama", "Hiroshima"],
  CN: ["Beijing", "Shanghai", "Guangdong", "Shenzhen", "Hong Kong", "Xinjiang", "Tibet", "Sichuan", "Wuhan"],
  FR: ["Paris", "Marseille", "Lyon", "Toulouse", "Nice", "Bordeaux", "Corsica", "Brittany"],
  ZA: ["Gauteng", "Johannesburg", "Cape Town", "Durban", "Pretoria", "KwaZulu-Natal", "Western Cape", "Eastern Cape"],
};
