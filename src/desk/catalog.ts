/**
 * Reference catalogs for the Global Desk: every sovereign country (UN members,
 * observers and Taiwan / Kosovo), a curated list of 100 globally prominent
 * entrepreneurs, and government + research & development agencies by nation.
 * These are names only. Everything quantitative on the desk is fetched live.
 */

import { CYBER, INTELLIGENCE } from "./agencies-intel";

export type Region = "Africa" | "Americas" | "Asia" | "Europe" | "Middle East" | "Oceania";
export const REGIONS: Region[] = ["Americas", "Europe", "Asia", "Middle East", "Africa", "Oceania"];

export interface Country {
  iso2: string;
  name: string;
  region: Region;
}

const RAW = `
DZ|Algeria|Africa;AO|Angola|Africa;BJ|Benin|Africa;BW|Botswana|Africa;BF|Burkina Faso|Africa;BI|Burundi|Africa;CV|Cabo Verde|Africa;CM|Cameroon|Africa;CF|Central African Republic|Africa;TD|Chad|Africa;KM|Comoros|Africa;CG|Congo|Africa;CD|DR Congo|Africa;CI|Côte d'Ivoire|Africa;DJ|Djibouti|Africa;EG|Egypt|Africa;GQ|Equatorial Guinea|Africa;ER|Eritrea|Africa;SZ|Eswatini|Africa;ET|Ethiopia|Africa;GA|Gabon|Africa;GM|Gambia|Africa;GH|Ghana|Africa;GN|Guinea|Africa;GW|Guinea-Bissau|Africa;KE|Kenya|Africa;LS|Lesotho|Africa;LR|Liberia|Africa;LY|Libya|Africa;MG|Madagascar|Africa;MW|Malawi|Africa;ML|Mali|Africa;MR|Mauritania|Africa;MU|Mauritius|Africa;MA|Morocco|Africa;MZ|Mozambique|Africa;NA|Namibia|Africa;NE|Niger|Africa;NG|Nigeria|Africa;RW|Rwanda|Africa;ST|São Tomé and Príncipe|Africa;SN|Senegal|Africa;SC|Seychelles|Africa;SL|Sierra Leone|Africa;SO|Somalia|Africa;ZA|South Africa|Africa;SS|South Sudan|Africa;SD|Sudan|Africa;TZ|Tanzania|Africa;TG|Togo|Africa;TN|Tunisia|Africa;UG|Uganda|Africa;ZM|Zambia|Africa;ZW|Zimbabwe|Africa;
AG|Antigua and Barbuda|Americas;AR|Argentina|Americas;BS|Bahamas|Americas;BB|Barbados|Americas;BZ|Belize|Americas;BO|Bolivia|Americas;BR|Brazil|Americas;CA|Canada|Americas;CL|Chile|Americas;CO|Colombia|Americas;CR|Costa Rica|Americas;CU|Cuba|Americas;DM|Dominica|Americas;DO|Dominican Republic|Americas;EC|Ecuador|Americas;SV|El Salvador|Americas;GD|Grenada|Americas;GT|Guatemala|Americas;GY|Guyana|Americas;HT|Haiti|Americas;HN|Honduras|Americas;JM|Jamaica|Americas;MX|Mexico|Americas;NI|Nicaragua|Americas;PA|Panama|Americas;PY|Paraguay|Americas;PE|Peru|Americas;KN|Saint Kitts and Nevis|Americas;LC|Saint Lucia|Americas;VC|Saint Vincent and the Grenadines|Americas;SR|Suriname|Americas;TT|Trinidad and Tobago|Americas;US|United States|Americas;UY|Uruguay|Americas;VE|Venezuela|Americas;
AF|Afghanistan|Asia;BD|Bangladesh|Asia;BT|Bhutan|Asia;BN|Brunei|Asia;KH|Cambodia|Asia;CN|China|Asia;IN|India|Asia;ID|Indonesia|Asia;JP|Japan|Asia;KZ|Kazakhstan|Asia;KG|Kyrgyzstan|Asia;LA|Laos|Asia;MY|Malaysia|Asia;MV|Maldives|Asia;MN|Mongolia|Asia;MM|Myanmar|Asia;NP|Nepal|Asia;KP|North Korea|Asia;PK|Pakistan|Asia;PH|Philippines|Asia;SG|Singapore|Asia;KR|South Korea|Asia;LK|Sri Lanka|Asia;TW|Taiwan|Asia;TJ|Tajikistan|Asia;TH|Thailand|Asia;TL|Timor-Leste|Asia;TM|Turkmenistan|Asia;UZ|Uzbekistan|Asia;VN|Vietnam|Asia;
AL|Albania|Europe;AD|Andorra|Europe;AM|Armenia|Europe;AT|Austria|Europe;AZ|Azerbaijan|Europe;BY|Belarus|Europe;BE|Belgium|Europe;BA|Bosnia and Herzegovina|Europe;BG|Bulgaria|Europe;HR|Croatia|Europe;CY|Cyprus|Europe;CZ|Czechia|Europe;DK|Denmark|Europe;EE|Estonia|Europe;FI|Finland|Europe;FR|France|Europe;GE|Georgia|Europe;DE|Germany|Europe;GR|Greece|Europe;HU|Hungary|Europe;IS|Iceland|Europe;IE|Ireland|Europe;IT|Italy|Europe;XK|Kosovo|Europe;LV|Latvia|Europe;LI|Liechtenstein|Europe;LT|Lithuania|Europe;LU|Luxembourg|Europe;MT|Malta|Europe;MD|Moldova|Europe;MC|Monaco|Europe;ME|Montenegro|Europe;NL|Netherlands|Europe;MK|North Macedonia|Europe;NO|Norway|Europe;PL|Poland|Europe;PT|Portugal|Europe;RO|Romania|Europe;RU|Russia|Europe;SM|San Marino|Europe;RS|Serbia|Europe;SK|Slovakia|Europe;SI|Slovenia|Europe;ES|Spain|Europe;SE|Sweden|Europe;CH|Switzerland|Europe;UA|Ukraine|Europe;GB|United Kingdom|Europe;VA|Vatican City|Europe;
BH|Bahrain|Middle East;IR|Iran|Middle East;IQ|Iraq|Middle East;IL|Israel|Middle East;JO|Jordan|Middle East;KW|Kuwait|Middle East;LB|Lebanon|Middle East;OM|Oman|Middle East;PS|Palestine|Middle East;QA|Qatar|Middle East;SA|Saudi Arabia|Middle East;SY|Syria|Middle East;TR|Türkiye|Middle East;AE|United Arab Emirates|Middle East;YE|Yemen|Middle East;
AU|Australia|Oceania;FJ|Fiji|Oceania;KI|Kiribati|Oceania;MH|Marshall Islands|Oceania;FM|Micronesia|Oceania;NR|Nauru|Oceania;NZ|New Zealand|Oceania;PW|Palau|Oceania;PG|Papua New Guinea|Oceania;WS|Samoa|Oceania;SB|Solomon Islands|Oceania;TO|Tonga|Oceania;TV|Tuvalu|Oceania;VU|Vanuatu|Oceania`;

export const COUNTRIES: Country[] = RAW.split(";")
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => {
    const [iso2, name, region] = s.split("|");
    return { iso2, name, region: region as Region };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

export const countryByIso = new Map(COUNTRIES.map((c) => [c.iso2, c]));

/** World Bank region names → desk regions (for the macro tables). */
export function deskRegion(wbRegion: string, iso2: string): Region {
  const c = countryByIso.get(iso2);
  if (c) return c.region;
  if (/Africa/i.test(wbRegion)) return "Africa";
  if (/America|Caribbean/i.test(wbRegion)) return "Americas";
  if (/Middle East/i.test(wbRegion)) return "Middle East";
  if (/Europe|Central Asia/i.test(wbRegion)) return "Europe";
  if (/Pacific/i.test(wbRegion)) return "Asia";
  return "Asia";
}

/* -------------------------------------------------------- entrepreneurs */

export interface Founder {
  name: string;
  company: string;
  country: string;
  sector: "AI & software" | "Hardware & chips" | "Commerce & retail" | "Finance" | "Media & consumer" | "Energy & industry" | "Mobility & space" | "Health & bio";
}

const F = (name: string, company: string, country: string, sector: Founder["sector"]): Founder => ({ name, company, country, sector });

export const FOUNDERS: Founder[] = [
  F("Elon Musk", "Tesla · SpaceX · xAI", "US", "Mobility & space"),
  F("Jeff Bezos", "Amazon · Blue Origin", "US", "Commerce & retail"),
  F("Mark Zuckerberg", "Meta", "US", "Media & consumer"),
  F("Larry Ellison", "Oracle", "US", "AI & software"),
  F("Bernard Arnault", "LVMH", "FR", "Commerce & retail"),
  F("Jensen Huang", "Nvidia", "US", "Hardware & chips"),
  F("Larry Page", "Google · Alphabet", "US", "AI & software"),
  F("Sergey Brin", "Google · Alphabet", "US", "AI & software"),
  F("Bill Gates", "Microsoft · Gates Foundation", "US", "AI & software"),
  F("Michael Dell", "Dell Technologies", "US", "Hardware & chips"),
  F("Warren Buffett", "Berkshire Hathaway", "US", "Finance"),
  F("Steve Ballmer", "Microsoft · LA Clippers", "US", "AI & software"),
  F("Mukesh Ambani", "Reliance Industries", "IN", "Energy & industry"),
  F("Gautam Adani", "Adani Group", "IN", "Energy & industry"),
  F("Amancio Ortega", "Inditex · Zara", "ES", "Commerce & retail"),
  F("Carlos Slim", "América Movil · Grupo Carso", "MX", "Media & consumer"),
  F("Michael Bloomberg", "Bloomberg LP", "US", "Finance"),
  F("Zhong Shanshan", "Nongfu Spring", "CN", "Media & consumer"),
  F("Zhang Yiming", "ByteDance", "CN", "Media & consumer"),
  F("Ma Huateng", "Tencent", "CN", "Media & consumer"),
  F("Jack Ma", "Alibaba · Ant Group", "CN", "Commerce & retail"),
  F("Colin Huang", "PDD · Temu", "CN", "Commerce & retail"),
  F("Lei Jun", "Xiaomi", "CN", "Hardware & chips"),
  F("Zeng Yuqun", "CATL", "CN", "Energy & industry"),
  F("Wang Chuanfu", "BYD", "CN", "Mobility & space"),
  F("William Ding", "NetEase", "CN", "Media & consumer"),
  F("Tadashi Yanai", "Fast Retailing · Uniqlo", "JP", "Commerce & retail"),
  F("Masayoshi Son", "SoftBank", "JP", "Finance"),
  F("Lee Jae-yong", "Samsung", "KR", "Hardware & chips"),
  F("Morris Chang", "TSMC", "TW", "Hardware & chips"),
  F("Sam Altman", "OpenAI", "US", "AI & software"),
  F("Dario Amodei", "Anthropic", "US", "AI & software"),
  F("Demis Hassabis", "Google DeepMind · Isomorphic", "GB", "AI & software"),
  F("Mustafa Suleyman", "Microsoft AI", "GB", "AI & software"),
  F("Arthur Mensch", "Mistral AI", "FR", "AI & software"),
  F("Alexandr Wang", "Scale AI · Meta", "US", "AI & software"),
  F("Liang Wenfeng", "DeepSeek", "CN", "AI & software"),
  F("Aravind Srinivas", "Perplexity", "US", "AI & software"),
  F("Lisa Su", "AMD", "US", "Hardware & chips"),
  F("Marc Benioff", "Salesforce", "US", "AI & software"),
  F("Brian Chesky", "Airbnb", "US", "Media & consumer"),
  F("Patrick Collison", "Stripe", "IE", "Finance"),
  F("John Collison", "Stripe", "IE", "Finance"),
  F("Daniel Ek", "Spotify", "SE", "Media & consumer"),
  F("Reed Hastings", "Netflix", "US", "Media & consumer"),
  F("Evan Spiegel", "Snap", "US", "Media & consumer"),
  F("Jack Dorsey", "Block", "US", "Finance"),
  F("Vitalik Buterin", "Ethereum", "CA", "Finance"),
  F("Changpeng Zhao", "Binance", "CA", "Finance"),
  F("Brian Armstrong", "Coinbase", "US", "Finance"),
  F("Michael Saylor", "Strategy", "US", "Finance"),
  F("Ken Griffin", "Citadel", "US", "Finance"),
  F("Stephen Schwarzman", "Blackstone", "US", "Finance"),
  F("Ray Dalio", "Bridgewater", "US", "Finance"),
  F("Larry Fink", "BlackRock", "US", "Finance"),
  F("Peter Thiel", "Palantir · Founders Fund", "US", "AI & software"),
  F("Alex Karp", "Palantir", "US", "AI & software"),
  F("Palmer Luckey", "Anduril", "US", "Hardware & chips"),
  F("Marc Andreessen", "Andreessen Horowitz", "US", "Finance"),
  F("Reid Hoffman", "LinkedIn · Greylock", "US", "AI & software"),
  F("Drew Houston", "Dropbox", "US", "AI & software"),
  F("Tobi Lütke", "Shopify", "CA", "Commerce & retail"),
  F("Melanie Perkins", "Canva", "AU", "AI & software"),
  F("Mike Cannon-Brookes", "Atlassian", "AU", "AI & software"),
  F("Scott Farquhar", "Atlassian", "AU", "AI & software"),
  F("Gina Rinehart", "Hancock Prospecting", "AU", "Energy & industry"),
  F("Andrew Forrest", "Fortescue", "AU", "Energy & industry"),
  F("Aliko Dangote", "Dangote Group", "NG", "Energy & industry"),
  F("Strive Masiyiwa", "Econet", "ZW", "Media & consumer"),
  F("Johann Rupert", "Richemont", "ZA", "Commerce & retail"),
  F("Nassef Sawiris", "OCI · Adidas", "EG", "Energy & industry"),
  F("Mo Ibrahim", "Celtel", "GB", "Media & consumer"),
  F("Iyinoluwa Aboyeji", "Flutterwave · Future Africa", "NG", "Finance"),
  F("Jorge Paulo Lemann", "3G Capital · AB InBev", "BR", "Media & consumer"),
  F("Marcos Galperin", "Mercado Libre", "AR", "Commerce & retail"),
  F("David Vélez", "Nubank", "CO", "Finance"),
  F("Ricardo Salinas Pliego", "Grupo Salinas", "MX", "Media & consumer"),
  F("Dieter Schwarz", "Schwarz Group · Lidl", "DE", "Commerce & retail"),
  F("Klaus-Michael Kühne", "Kühne + Nagel", "DE", "Energy & industry"),
  F("Hasso Plattner", "SAP", "DE", "AI & software"),
  F("François Pinault", "Kering", "FR", "Commerce & retail"),
  F("Xavier Niel", "Iliad", "FR", "Media & consumer"),
  F("Giovanni Ferrero", "Ferrero", "IT", "Media & consumer"),
  F("Stefan Persson", "H&M", "SE", "Commerce & retail"),
  F("Niklas Zennström", "Skype · Atomico", "SE", "Finance"),
  F("James Dyson", "Dyson", "GB", "Hardware & chips"),
  F("Richard Branson", "Virgin Group", "GB", "Mobility & space"),
  F("Jim Ratcliffe", "Ineos", "GB", "Energy & industry"),
  F("Nikolay Storonsky", "Revolut", "GB", "Finance"),
  F("Pavel Durov", "Telegram", "AE", "Media & consumer"),
  F("Azim Premji", "Wipro", "IN", "AI & software"),
  F("Shiv Nadar", "HCLTech", "IN", "AI & software"),
  F("Nandan Nilekani", "Infosys", "IN", "AI & software"),
  F("Kumar Mangalam Birla", "Aditya Birla Group", "IN", "Energy & industry"),
    F("Forrest Li", "Sea Limited", "SG", "Commerce & retail"),
  F("Anthony Tan", "Grab", "SG", "Mobility & space"),
  F("Kim Beom-su", "Kakao", "KR", "Media & consumer"),
  F("Hiroshi Mikitani", "Rakuten", "JP", "Commerce & retail"),
  F("Anne Wojcicki", "23andMe", "US", "Health & bio"),
  F("Stéphane Bancel", "Moderna", "FR", "Health & bio"),
  F("Uğur Şahin", "BioNTech", "DE", "Health & bio"),
].filter((f, i, a) => a.findIndex((g) => g.name === f.name) === i)
  .slice(0, 100);

export const FOUNDER_SECTORS = [...new Set(FOUNDERS.map((f) => f.sector))];

/* ------------------------------------------------- government & R&D */

export interface Agency {
  name: string;
  short?: string;
  country: string;
  kind: "Space" | "Science funding" | "Research institute" | "Defence R&D" | "Health" | "Energy" | "Standards & digital" | "Central government" | "Intelligence" | "Cyber security";
}

const A = (country: string, kind: Agency["kind"], name: string, short?: string): Agency => ({ country, kind, name, short });

export const AGENCIES: Agency[] = [
  // United States
  A("US", "Space", "National Aeronautics and Space Administration", "NASA"),
  A("US", "Defence R&D", "Defense Advanced Research Projects Agency", "DARPA"),
  A("US", "Science funding", "National Science Foundation", "NSF"),
  A("US", "Health", "National Institutes of Health", "NIH"),
  A("US", "Energy", "Department of Energy Office of Science", "DOE"),
  A("US", "Standards & digital", "National Institute of Standards and Technology", "NIST"),
  A("US", "Health", "Advanced Research Projects Agency for Health", "ARPA-H"),
  A("US", "Research institute", "National Oceanic and Atmospheric Administration", "NOAA"),
  // Canada
  A("CA", "Space", "Canadian Space Agency", "CSA"),
  A("CA", "Research institute", "National Research Council Canada", "NRC"),
  // Mexico / Brazil / Argentina / Chile
  A("MX", "Science funding", "Secretaría de Ciencia, Humanidades, Tecnología e Innovación", "SECIHTI"),
  A("BR", "Space", "Brazilian Space Agency", "AEB"),
  A("BR", "Research institute", "Brazilian Agricultural Research Corporation", "Embrapa"),
  A("BR", "Science funding", "National Council for Scientific and Technological Development", "CNPq"),
  A("AR", "Research institute", "National Scientific and Technical Research Council", "CONICET"),
  A("AR", "Space", "Comisión Nacional de Actividades Espaciales", "CONAE"),
  A("CL", "Science funding", "Agencia Nacional de Investigación y Desarrollo", "ANID"),
  // Europe — EU level
  A("EU", "Space", "European Space Agency", "ESA"),
  A("EU", "Research institute", "European Organization for Nuclear Research", "CERN"),
  A("EU", "Science funding", "European Research Council", "ERC"),
  A("EU", "Research institute", "European Molecular Biology Laboratory", "EMBL"),
  A("EU", "Research institute", "European Southern Observatory", "ESO"),
  A("EU", "Research institute", "European Commission Joint Research Centre", "JRC"),
  // United Kingdom
  A("GB", "Science funding", "UK Research and Innovation", "UKRI"),
  A("GB", "Defence R&D", "Advanced Research and Invention Agency", "ARIA"),
  A("GB", "Space", "UK Space Agency", "UKSA"),
  A("GB", "Standards & digital", "AI Security Institute", "AISI"),
  A("GB", "Defence R&D", "Defence Science and Technology Laboratory", "Dstl"),
  // Germany
  A("DE", "Research institute", "Max Planck Society", "MPG"),
  A("DE", "Research institute", "Fraunhofer Society", "Fraunhofer"),
  A("DE", "Space", "German Aerospace Center", "DLR"),
  A("DE", "Science funding", "German Research Foundation", "DFG"),
  A("DE", "Defence R&D", "Federal Agency for Disruptive Innovation", "SPRIND"),
  // France
  A("FR", "Research institute", "French National Centre for Scientific Research", "CNRS"),
  A("FR", "Space", "Centre National d'Études Spatiales", "CNES"),
  A("FR", "Energy", "French Alternative Energies and Atomic Energy Commission", "CEA"),
  A("FR", "Research institute", "Inria", "Inria"),
  A("FR", "Health", "Institut Pasteur"),
  // Others in Europe
  A("IT", "Space", "Italian Space Agency", "ASI"),
  A("IT", "Research institute", "National Research Council of Italy", "CNR"),
  A("ES", "Research institute", "Spanish National Research Council", "CSIC"),
  A("NL", "Research institute", "Netherlands Organisation for Applied Scientific Research", "TNO"),
  A("CH", "Science funding", "Swiss National Science Foundation", "SNSF"),
  A("SE", "Science funding", "Swedish Research Council"),
  A("FI", "Research institute", "VTT Technical Research Centre of Finland", "VTT"),
  A("NO", "Science funding", "Research Council of Norway"),
  A("DK", "Science funding", "Innovation Fund Denmark"),
  A("PL", "Research institute", "Polish Academy of Sciences", "PAN"),
  A("UA", "Research institute", "National Academy of Sciences of Ukraine", "NASU"),
  A("RU", "Space", "Roscosmos"),
  A("RU", "Research institute", "Russian Academy of Sciences", "RAS"),
  A("EE", "Standards & digital", "Estonian Information System Authority", "RIA"),
  // Middle East
  A("IL", "Space", "Israel Space Agency", "ISA"),
  A("IL", "Science funding", "Israel Innovation Authority"),
  A("AE", "Space", "Mohammed bin Rashid Space Centre", "MBRSC"),
  A("AE", "Research institute", "Technology Innovation Institute", "TII"),
  A("SA", "Research institute", "King Abdulaziz City for Science and Technology", "KACST"),
  A("SA", "Space", "Saudi Space Agency"),
  A("TR", "Science funding", "Scientific and Technological Research Council of Türkiye", "TÜBİTAK"),
  A("TR", "Space", "Turkish Space Agency", "TUA"),
  A("IR", "Space", "Iranian Space Agency", "ISA"),
  A("QA", "Science funding", "Qatar Research, Development and Innovation Council", "QRDI"),
  // Asia
  A("CN", "Research institute", "Chinese Academy of Sciences", "CAS"),
  A("CN", "Space", "China National Space Administration", "CNSA"),
  A("CN", "Science funding", "National Natural Science Foundation of China", "NSFC"),
  A("CN", "Central government", "Ministry of Science and Technology of China", "MOST"),
  A("JP", "Space", "Japan Aerospace Exploration Agency", "JAXA"),
  A("JP", "Research institute", "RIKEN"),
  A("JP", "Science funding", "Japan Science and Technology Agency", "JST"),
  A("JP", "Research institute", "National Institute of Advanced Industrial Science and Technology", "AIST"),
  A("KR", "Space", "Korea AeroSpace Administration", "KASA"),
  A("KR", "Research institute", "Korea Advanced Institute of Science and Technology", "KAIST"),
  A("KR", "Research institute", "Electronics and Telecommunications Research Institute", "ETRI"),
  A("TW", "Research institute", "Industrial Technology Research Institute", "ITRI"),
  A("TW", "Research institute", "Academia Sinica"),
  A("IN", "Space", "Indian Space Research Organisation", "ISRO"),
  A("IN", "Defence R&D", "Defence Research and Development Organisation", "DRDO"),
  A("IN", "Research institute", "Council of Scientific and Industrial Research", "CSIR"),
  A("IN", "Science funding", "Anusandhan National Research Foundation", "ANRF"),
  A("SG", "Research institute", "Agency for Science, Technology and Research", "A*STAR"),
  A("SG", "Standards & digital", "Infocomm Media Development Authority", "IMDA"),
  A("ID", "Research institute", "National Research and Innovation Agency", "BRIN"),
  A("MY", "Space", "Malaysian Space Agency", "MYSA"),
  A("TH", "Research institute", "National Science and Technology Development Agency", "NSTDA"),
  A("VN", "Research institute", "Vietnam Academy of Science and Technology", "VAST"),
  A("PK", "Space", "Space and Upper Atmosphere Research Commission", "SUPARCO"),
  A("BD", "Research institute", "Bangladesh Council of Scientific and Industrial Research", "BCSIR"),
  A("KZ", "Space", "Kazakhstan Aerospace Committee"),
  // Oceania
  A("AU", "Research institute", "Commonwealth Scientific and Industrial Research Organisation", "CSIRO"),
  A("AU", "Space", "Australian Space Agency"),
  A("AU", "Science funding", "Australian Research Council", "ARC"),
  A("NZ", "Research institute", "Earth Sciences New Zealand"),
  // Africa
  A("ZA", "Science funding", "National Research Foundation South Africa", "NRF"),
  A("ZA", "Research institute", "Council for Scientific and Industrial Research South Africa", "CSIR"),
  A("ZA", "Space", "South African National Space Agency", "SANSA"),
  A("NG", "Space", "National Space Research and Development Agency", "NASRDA"),
  A("EG", "Space", "Egyptian Space Agency", "EgSA"),
  A("KE", "Space", "Kenya Space Agency"),
  A("ET", "Space", "Ethiopian Space Science and Geospatial Institute", "SSGI"),
  A("MA", "Research institute", "National Centre for Scientific and Technical Research", "CNRST"),
  A("RW", "Research institute", "National Council for Science and Technology Rwanda", "NCST"),
  A("XX", "Space", "African Space Agency", "AfSA"),
  // Multilateral
  A("XX", "Research institute", "International Atomic Energy Agency", "IAEA"),
  A("XX", "Health", "World Health Organization", "WHO"),
  A("XX", "Standards & digital", "International Telecommunication Union", "ITU"),
  A("XX", "Research institute", "World Meteorological Organization", "WMO"),
];

// every nation's intelligence services and national cyber agencies (see agencies-intel.ts)
AGENCIES.push(...INTELLIGENCE.map(([country, name, short]) => A(country, "Intelligence", name, short)), ...CYBER.map(([country, name, short]) => A(country, "Cyber security", name, short)));


export const AGENCY_KINDS = [...new Set(AGENCIES.map((a) => a.kind))];

export const placeName = (code: string) => (code === "EU" ? "Europe (multinational)" : code === "XX" ? "International" : countryByIso.get(code)?.name ?? code);

/* -------------------------------------------- technology topics */

export const TECH_TOPICS = [
  { id: "ai", label: "Artificial intelligence", q: '"artificial intelligence" OR "machine learning" OR chatbot' },
  { id: "chips", label: "Semiconductors", q: 'semiconductor OR chipmaker OR "chip plant"' },
  { id: "space", label: "Space", q: "space launch OR satellite OR spacecraft" },
  { id: "quantum", label: "Quantum", q: '"quantum computing" OR "quantum computer"' },
  { id: "bio", label: "Biotech", q: "biotech OR genomics OR vaccine" },
  { id: "energy", label: "Energy tech", q: '"nuclear fusion" OR battery OR "solar power" OR "small modular reactor"' },
  { id: "telecom", label: "Telecom", q: 'telecom OR broadband OR "undersea cable" OR spectrum' },
  { id: "cyber", label: "Cybersecurity", q: "cybersecurity OR cyberattack OR ransomware" },
] as const;

/* --------------------------------------------- world clocks */

/** Exchanges in the order the sun reaches them, from the date line westward. */
export const MARKETS = [
  { iso: "AU", city: "Sydney", tz: "Australia/Sydney", open: [10, 16] as const, ex: "ASX" },
  { iso: "JP", city: "Tokyo", tz: "Asia/Tokyo", open: [9, 15.5] as const, ex: "TSE" },
  { iso: "CN", city: "Shanghai", tz: "Asia/Shanghai", open: [9.5, 15] as const, ex: "SSE" },
  { iso: "HK", city: "Hong Kong", tz: "Asia/Hong_Kong", open: [9.5, 16] as const, ex: "HKEX" },
  { iso: "IN", city: "Mumbai", tz: "Asia/Kolkata", open: [9.25, 15.5] as const, ex: "NSE" },
  { iso: "AE", city: "Dubai", tz: "Asia/Dubai", open: [10, 15] as const, ex: "DFM" },
  { iso: "ZA", city: "Johannesburg", tz: "Africa/Johannesburg", open: [9, 17] as const, ex: "JSE" },
  { iso: "DE", city: "Frankfurt", tz: "Europe/Berlin", open: [9, 17.5] as const, ex: "XETRA" },
  { iso: "GB", city: "London", tz: "Europe/London", open: [8, 16.5] as const, ex: "LSE" },
  { iso: "BR", city: "São Paulo", tz: "America/Sao_Paulo", open: [10, 17] as const, ex: "B3" },
  { iso: "US", city: "New York", tz: "America/New_York", open: [9.5, 16] as const, ex: "NYSE" },
];

/**
 * GDELT's `sourcecountry:` takes the country name with spaces removed, in its
 * own spelling. These are the ones that differ from ours.
 */
const GDELT_NAME: Record<string, string> = {
  CI: "ivorycoast", CD: "democraticrepublicofthecongo", CG: "republicofthecongo", CZ: "czechrepublic", TR: "turkey",
  KR: "southkorea", KP: "northkorea", MK: "macedonia", SZ: "swaziland", CV: "capeverde", TL: "easttimor", MM: "burma",
  VA: "vaticancity", PS: "westbank", FM: "micronesia", ST: "saotomeandprincipe", GB: "unitedkingdom", US: "unitedstates",
};
export const gdeltCountry = (c: Country) => GDELT_NAME[c.iso2] ?? c.name.toLowerCase().normalize("NFKD").replace(/[^a-z]/g, "");
