/**
 * Where each nation keeps its government sites: the domain ending its
 * ministries and agencies live under. Most follow gov.<country code>; the
 * ones listed here do not, or were checked by name. A country not listed
 * falls back to gov.<cc> and the desk says the ending is assumed.
 */
const KNOWN: Record<string, string> = {
  US: "gov", GB: "gov.uk", FR: "gouv.fr", DE: "bund.de", JP: "go.jp", KR: "go.kr", ID: "go.id", TH: "go.th", KE: "go.ke", TZ: "go.tz", UG: "go.ug", CR: "go.cr",
  MX: "gob.mx", ES: "gob.es", AR: "gob.ar", CL: "gob.cl", PE: "gob.pe", EC: "gob.ec", BO: "gob.bo", VE: "gob.ve", GT: "gob.gt", SV: "gob.sv", HN: "gob.hn", NI: "gob.ni", DO: "gob.do", PA: "gob.pa", CU: "gob.cu", UY: "gub.uy",
  CA: "gc.ca", CH: "admin.ch", AT: "gv.at", NL: "overheid.nl", BE: "fgov.be", SE: "regeringen.se", NO: "regjeringen.no", NZ: "govt.nz", BG: "government.bg", LU: "public.lu", MC: "gouv.mc", EE: "riik.ee", MU: "govmu.org", LI: "llv.li", IS: "government.is",
  SN: "gouv.sn", CI: "gouv.ci", CD: "gouv.cd", BJ: "gouv.bj", TG: "gouv.tg", NE: "gouv.ne", HT: "gouv.ht",
  CO: "gov.co", BR: "gov.br", PY: "gov.py", IT: "gov.it", RU: "gov.ru", CN: "gov.cn", IN: "gov.in", PK: "gov.pk", BD: "gov.bd", LK: "gov.lk", NP: "gov.np", AU: "gov.au", ZA: "gov.za", NG: "gov.ng", GH: "gov.gh", EG: "gov.eg", SA: "gov.sa", AE: "gov.ae", IL: "gov.il", TR: "gov.tr", IR: "gov.ir", IQ: "gov.iq", UA: "gov.ua", PL: "gov.pl", CZ: "gov.cz", SK: "gov.sk", HU: "gov.hu", RO: "gov.ro", GR: "gov.gr", PT: "gov.pt", IE: "gov.ie", SG: "gov.sg", MY: "gov.my", PH: "gov.ph", VN: "gov.vn", TW: "gov.tw", HK: "gov.hk", KZ: "gov.kz", MA: "gov.ma", DZ: "gov.dz", TN: "gov.tn", ET: "gov.et", RW: "gov.rw", FI: "gov.fi", LV: "gov.lv", SI: "gov.si", HR: "gov.hr", RS: "gov.rs", BA: "gov.ba", ME: "gov.me", MK: "gov.mk", AL: "gov.al", MD: "gov.md", GE: "gov.ge", AM: "gov.am", AZ: "gov.az", BY: "gov.by", UZ: "gov.uz", KG: "gov.kg", MN: "gov.mn", AF: "gov.af", MM: "gov.mm", KH: "gov.kh", LA: "gov.la", BN: "gov.bn", BT: "gov.bt", MV: "gov.mv", JO: "gov.jo", LB: "gov.lb", SY: "gov.sy", KW: "gov.kw", QA: "gov.qa", BH: "gov.bh", OM: "gov.om", YE: "gov.ye", LY: "gov.ly", SD: "gov.sd", ZM: "gov.zm", ZW: "gov.zw", BW: "gov.bw", NA: "gov.na", MZ: "gov.mz", AO: "gov.ao", MW: "gov.mw", LS: "gov.ls", SZ: "gov.sz", SC: "gov.sc", JM: "gov.jm", TT: "gov.tt", BB: "gov.bb", BS: "gov.bs", BZ: "gov.bz", GY: "gov.gy", SR: "gov.sr", FJ: "gov.fj", PG: "gov.pg", CY: "gov.cy", MT: "gov.mt", CM: "gov.cm", BF: "gov.bf", MG: "gov.mg", LT: "gov.lt", TM: "gov.tm",
};

export const govSuffix = (iso2: string): { suffix: string; assumed: boolean } => {
  const known = KNOWN[iso2.toUpperCase()];
  return known ? { suffix: known, assumed: false } : { suffix: `gov.${iso2.toLowerCase()}`, assumed: true };
};

/** The country whose government ending a host sits under, or null: only such hosts may be asked about. */
export function govCountryOf(host: string, codes: Iterable<string>): string | null {
  const h = host.toLowerCase();
  let best: [string, number] | null = null;
  for (const c of codes) {
    const { suffix } = govSuffix(c);
    if ((h === suffix || h.endsWith(`.${suffix}`)) && (!best || suffix.length > best[1])) best = [c, suffix.length];
  }
  return best?.[0] ?? null;
}
