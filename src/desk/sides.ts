import { countryByIso } from "./catalog";
import { OUTLETS } from "./outlets";

/**
 * "The other side": for a headline, the countries whose own press is worth
 * reading next to it. Those are the countries the headline names, plus the
 * other party in a standing conflict or dispute when only one side is named
 * (a story about Ukraine's peace talks leads to Russia's press, and back).
 * Only countries with their own newsrooms on the desk are offered, and never
 * the publisher's own country.
 */

/** Words that name a country in an English headline: name, people, capital, seat of power. */
const NAMES: Record<string, string> = {
  US: "united states|u\\.s\\.|us|usa|america|american|americans|washington|white house|pentagon|trump",
  GB: "united kingdom|uk|u\\.k\\.|britain|british|england|english|scotland|london|downing street",
  CA: "canada|canadian|canadians|ottawa",
  AU: "australia|australian|australians|canberra",
  NZ: "new zealand|kiwi|wellington",
  IE: "ireland|irish|dublin",
  IN: "india|indian|indians|new delhi|delhi|modi",
  PK: "pakistan|pakistani|pakistanis|islamabad",
  BD: "bangladesh|bangladeshi|dhaka",
  JP: "japan|japanese|tokyo",
  KR: "south korea|south korean|seoul",
  CN: "china|chinese|beijing|xi jinping",
  HK: "hong kong",
  TW: "taiwan|taiwanese|taipei",
  SG: "singapore|singaporean",
  MY: "malaysia|malaysian|kuala lumpur",
  ID: "indonesia|indonesian|jakarta",
  PH: "philippines|philippine|filipino|manila",
  VN: "vietnam|vietnamese|hanoi",
  DE: "germany|german|germans|berlin",
  FR: "france|french|paris|macron|elysee",
  ES: "spain|spanish|madrid",
  IT: "italy|italian|rome",
  NL: "netherlands|dutch|amsterdam|the hague",
  CH: "switzerland|swiss|bern",
  AT: "austria|austrian|vienna",
  SE: "sweden|swedish|stockholm",
  NO: "norway|norwegian|oslo",
  DK: "denmark|danish|copenhagen|greenland",
  PL: "poland|polish|warsaw",
  UA: "ukraine|ukrainian|ukrainians|kyiv|kiev|zelensky|zelenskyy",
  RU: "russia|russian|russians|moscow|kremlin|putin",
  TR: "turkey|türkiye|turkish|ankara|erdogan",
  GR: "greece|greek|athens",
  PT: "portugal|portuguese|lisbon",
  HU: "hungary|hungarian|budapest|orban",
  IL: "israel|israeli|israelis|jerusalem|netanyahu|idf",
  AE: "united arab emirates|uae|emirati|abu dhabi|dubai",
  QA: "qatar|qatari|doha",
  IR: "iran|iranian|iranians|tehran",
  NG: "nigeria|nigerian|nigerians|abuja|lagos",
  KE: "kenya|kenyan|nairobi",
  ZA: "south africa|south african|pretoria|johannesburg",
  GH: "ghana|ghanaian|accra",
  ZW: "zimbabwe|zimbabwean|harare",
  BR: "brazil|brazilian|brasilia|lula",
  MX: "mexico|mexican|mexicans",
  AR: "argentina|argentine|buenos aires|milei",
  CO: "colombia|colombian|bogota",
  VE: "venezuela|venezuelan|caracas|maduro",
  CU: "cuba|cuban|havana",
  JM: "jamaica|jamaican|kingston",
};

/** Standing conflicts and disputes: each side's press tells it differently. */
const PAIRS: [string, string][] = [
  ["UA", "RU"],
  ["IL", "IR"],
  ["IL", "QA"], // Al Jazeera, the nearest regional voice for Gaza
  ["CN", "TW"],
  ["IN", "PK"],
  ["US", "CN"],
  ["US", "IR"],
  ["US", "VE"],
  ["US", "CU"],
  ["US", "RU"],
  ["GB", "AR"],
];

const MATCHERS = Object.entries(NAMES).map(([iso, words]) => [iso, new RegExp(`(?:^|[^\\p{L}])(?:${words})(?=$|[^\\p{L}])`, "iu")] as const);
const US_SHORT = /(?:^|[^\p{L}])US(?=$|[^\p{L}])/u; // "US" only in capitals, never "us"

/** Which country a publisher belongs to, from the outlet catalogue. */
const HOME = new Map<string, string>(Object.entries(OUTLETS).flatMap(([iso, xs]) => xs.map((x) => [x.name.toLowerCase(), iso] as [string, string])));

/** Countries the headline names, in the order they appear. */
export function named(title: string): string[] {
  const hits: [string, number][] = [];
  for (const [iso, re] of MATCHERS) {
    if (iso === "US") {
      const m = title.match(/(?:^|[^\p{L}])(?:united states|u\.s\.|usa|america|american|americans|washington|white house|pentagon|trump)(?=$|[^\p{L}])/iu) ?? title.match(US_SHORT);
      if (m) hits.push([iso, m.index ?? 0]);
      continue;
    }
    const m = title.match(re);
    if (m) hits.push([iso, m.index ?? 0]);
  }
  return hits.sort((a, b) => a[1] - b[1]).map(([iso]) => iso);
}

export interface Side {
  iso2: string;
  name: string;
  /** why it is offered: the headline names it, or it is the other party */
  why: "named" | "other";
}

/** The sides worth reading for one story, at most three, the other party first. */
export function sidesFor(title: string, source: string): Side[] {
  const home = HOME.get(source.toLowerCase());
  const inHeadline = named(title);
  const others: string[] = [];
  for (const iso of inHeadline) {
    // America is in so many headlines that its rivals are offered only when it is the story
    if (iso === "US" && inHeadline.length > 1) continue;
    for (const [a, b] of PAIRS) {
      const other = a === iso ? b : b === iso ? a : null;
      if (other && !inHeadline.includes(other) && !others.includes(other)) others.push(other);
    }
  }
  const list: Side[] = [
    ...others.map((iso2) => ({ iso2, why: "other" as const })),
    ...inHeadline.map((iso2) => ({ iso2, why: "named" as const })),
  ]
    .filter((s) => s.iso2 !== home && OUTLETS[s.iso2]?.length)
    .map((s) => ({ ...s, name: countryByIso.get(s.iso2)?.name ?? (s.iso2 === "HK" ? "Hong Kong" : s.iso2) }));
  return list.slice(0, 3);
}

/* ---------- matching one story against another country's press ---------- */

const STOP = new Set(
  "a an the and or but of to in on at for from with by as is are was were be been has have had will would could should may might says said say after over into amid about against new more than this that these those its their his her who what when where why how not no yes it he she they we you all out up down off top first last week year years day today live latest report reports".split(" "),
);

/** The words that carry a headline's meaning: lowercased, no stop words, plural-trimmed. */
export function keywords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w)),
  );
}

/** How closely a candidate story covers the same event: shared meaning words, weighted by rarity of length. */
export function overlap(a: Set<string>, b: Set<string>) {
  let shared = 0;
  let weight = 0;
  for (const w of a) if (b.has(w)) {
    shared++;
    weight += w.length >= 7 ? 1.5 : 1;
  }
  return { shared, score: weight / Math.sqrt(Math.max(1, a.size)) };
}
