/**
 * What the charts desk can draw, and from where.
 *
 *  stock indexes  each exchange's benchmark, read from Yahoo Finance's public
 *                 chart feed. Exchanges license their own index feeds, so
 *                 this is the nearest public record with no key; prices can
 *                 be delayed by the exchange (usually 15 minutes).
 *  currencies     local currency per US dollar: the same public feed where it
 *                 carries the pair (daily open and close), otherwise the Bank
 *                 for International Settlements' own daily series, collected
 *                 from central banks.
 *  commodities    the front futures contract on its home exchange, same feed.
 *
 * Every symbol here is checked by /api/feed?src=chartcheck; ones that stop
 * answering are pruned.
 */
export interface Instrument {
  sym: string;
  name: string;
  /** the exchange or market it is from */
  venue: string;
}

const i = (sym: string, name: string, venue: string): Instrument => ({ sym, name, venue });

/** One benchmark index per country that has a stock exchange with a public index. */
export const INDEXES: Record<string, Instrument> = {
  US: i("^GSPC", "S&P 500", "New York"),
  CA: i("^GSPTSE", "S&P/TSX Composite", "Toronto"),
  MX: i("^MXX", "IPC", "Mexico City"),
  BR: i("^BVSP", "Ibovespa", "São Paulo"),
  AR: i("^MERV", "MERVAL", "Buenos Aires"),
  CL: i("^IPSA", "S&P IPSA", "Santiago"),
  PE: i("^SPBLPGPT", "S&P/BVL Peru General", "Lima"),
  CO: i("^COLCAP", "MSCI COLCAP", "Bogotá"),
  JM: i("^JSEMI", "JSE Market Index", "Kingston"),
  GB: i("^FTSE", "FTSE 100", "London"),
  IE: i("^ISEQ", "ISEQ All Share", "Dublin"),
  DE: i("^GDAXI", "DAX", "Frankfurt"),
  FR: i("^FCHI", "CAC 40", "Paris"),
  IT: i("FTSEMIB.MI", "FTSE MIB", "Milan"),
  ES: i("^IBEX", "IBEX 35", "Madrid"),
  PT: i("PSI20.LS", "PSI", "Lisbon"),
  NL: i("^AEX", "AEX", "Amsterdam"),
  BE: i("^BFX", "BEL 20", "Brussels"),
  CH: i("^SSMI", "SMI", "Zurich"),
  AT: i("^ATX", "ATX", "Vienna"),
  SE: i("^OMX", "OMX Stockholm 30", "Stockholm"),
  NO: i("OSEBX.OL", "Oslo Børs Benchmark", "Oslo"),
  DK: i("^OMXC25", "OMX Copenhagen 25", "Copenhagen"),
  FI: i("^OMXH25", "OMX Helsinki 25", "Helsinki"),
  IS: i("^OMXIPI", "OMX Iceland All-Share", "Reykjavík"),
  EE: i("^OMXTGI", "OMX Tallinn", "Tallinn"),
  LV: i("^OMXRGI", "OMX Riga", "Riga"),
  LT: i("^OMXVGI", "OMX Vilnius", "Vilnius"),
  PL: i("WIG20.WA", "WIG20", "Warsaw"),
  CZ: i("^PX", "PX", "Prague"),
  HU: i("^BUX.BD", "BUX", "Budapest"),
  RO: i("^BETI", "BET", "Bucharest"),
  GR: i("GD.AT", "Athens General", "Athens"),
  TR: i("XU100.IS", "BIST 100", "Istanbul"),
  RU: i("IMOEX.ME", "MOEX Russia", "Moscow"),
  IL: i("^TA125.TA", "TA-125", "Tel Aviv"),
  SA: i("^TASI.SR", "Tadawul All Share", "Riyadh"),
  AE: i("^DFMGI", "DFM General", "Dubai"),
  QA: i("^QSI", "QE Index", "Doha"),
  KW: i("^BKP.KW", "Boursa Kuwait Premier", "Kuwait City"),
  EG: i("^CASE30", "EGX 30", "Cairo"),
  ZA: i("^J203.JO", "FTSE/JSE All Share", "Johannesburg"),
  NG: i("^NGSEINDX", "NGX All Share", "Lagos"),
  KE: i("^NSE20", "NSE 20", "Nairobi"),
  MA: i("^MASI", "MASI", "Casablanca"),
  JP: i("^N225", "Nikkei 225", "Tokyo"),
  CN: i("000001.SS", "SSE Composite", "Shanghai"),
  HK: i("^HSI", "Hang Seng", "Hong Kong"),
  TW: i("^TWII", "TAIEX", "Taipei"),
  KR: i("^KS11", "KOSPI", "Seoul"),
  IN: i("^BSESN", "S&P BSE Sensex", "Mumbai"),
  PK: i("^KSE", "KSE 100", "Karachi"),
  LK: i("^CSE", "CSE All Share", "Colombo"),
  BD: i("^DSEX", "DSEX", "Dhaka"),
  SG: i("^STI", "Straits Times", "Singapore"),
  MY: i("^KLSE", "FTSE Bursa Malaysia KLCI", "Kuala Lumpur"),
  ID: i("^JKSE", "IDX Composite", "Jakarta"),
  TH: i("^SET.BK", "SET", "Bangkok"),
  PH: i("PSEI.PS", "PSEi", "Manila"),
  VN: i("^VNINDEX.VN", "VN-Index", "Ho Chi Minh City"),
  AU: i("^AXJO", "S&P/ASX 200", "Sydney"),
  NZ: i("^NZ50", "S&P/NZX 50", "Wellington"),
};

/** Benchmarks that belong to no single country. */
export const GLOBAL: Record<string, Instrument & { unit: string }> = {
  gold: { ...i("GC=F", "Gold", "COMEX"), unit: "US$ / troy oz" },
  silver: { ...i("SI=F", "Silver", "COMEX"), unit: "US$ / troy oz" },
  copper: { ...i("HG=F", "Copper", "COMEX"), unit: "US$ / lb" },
  brent: { ...i("BZ=F", "Brent crude", "ICE"), unit: "US$ / barrel" },
  wti: { ...i("CL=F", "WTI crude", "NYMEX"), unit: "US$ / barrel" },
  natgas: { ...i("NG=F", "Natural gas", "NYMEX"), unit: "US$ / MMBtu" },
  wheat: { ...i("ZW=F", "Wheat", "CBOT"), unit: "US¢ / bushel" },
  corn: { ...i("ZC=F", "Corn", "CBOT"), unit: "US¢ / bushel" },
  us10y: { ...i("^TNX", "US 10-year Treasury yield", "Cboe"), unit: "%" },
  vix: { ...i("^VIX", "VIX volatility", "Cboe"), unit: "index" },
  dollar: { ...i("DX-Y.NYB", "US dollar index", "ICE"), unit: "index" },
  dow: { ...i("^DJI", "Dow Jones Industrial", "New York"), unit: "index" },
  nasdaq: { ...i("^IXIC", "Nasdaq Composite", "New York"), unit: "index" },
  eurostoxx: { ...i("^STOXX50E", "EURO STOXX 50", "Eurex"), unit: "index" },
};

export type ChartKind = "index" | "fx";
