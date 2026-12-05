import { asInfo, hostOf, named, neighbours, operatorOf, originOf, pool, qid, sparql, TIER1 } from "./infra";
import { j } from "./watch";

/**
 * One page per network or company: everything the public record says about
 * it, and every link out of it, so a reader can keep following the chain.
 */

export async function networkEntity(asn: number) {
  const [info, ov, pfx, nb, owners] = await Promise.all([
    asInfo(asn),
    j<{ data?: { holder?: string; announced?: boolean; block?: { desc?: string } } }>(`https://stat.ripe.net/data/as-overview/data.json?resource=AS${asn}`, {}, 7000).catch(() => null),
    j<{ data?: { prefixes?: { prefix: string }[] } }>(`https://stat.ripe.net/data/announced-prefixes/data.json?resource=AS${asn}`, {}, 8000).catch(() => null),
    neighbours(asn),
    sparql(`SELECT ?e ?eLabel ?b ?bLabel ?bc ?human ?state WHERE { ?e wdt:P3797 "${asn}". OPTIONAL { ?e (wdt:P749|wdt:P127)+ ?b. OPTIONAL { ?b wdt:P17 ?k. ?k wdt:P297 ?bc } BIND(EXISTS { ?b wdt:P31 wd:Q5 } AS ?human) BIND(EXISTS { ?b wdt:P31/wdt:P279* wd:Q7275 } AS ?state) } SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } LIMIT 60`, 10_000).catch(() => []),
  ]);
  const prefixes = pfx?.data?.prefixes ?? [];
  const v4 = prefixes.filter((p) => p.prefix.includes("."));
  const addresses = v4.reduce((s, p) => s + 2 ** (32 - Number(p.prefix.split("/")[1] ?? 32)), 0);
  const ups = await pool(nb.up.slice(0, 8), 8, async (u) => ({ ...(await asInfo(u.asn)), power: u.power, backbone: TIER1.has(u.asn) }));
  const company = owners.find((b) => b["e"]?.value);
  const chain = owners.filter((b) => named(b, "bLabel")).map((b) => ({ q: qid(b["b"]?.value), name: named(b, "bLabel")!, country: b["bc"]?.value ?? null, what: b["human"]?.value === "true" ? "person" : b["state"]?.value === "true" ? "state" : "organisation" }));
  return {
    kind: "network" as const,
    asn, name: info.name, holder: ov?.data?.holder ?? null, operator: operatorOf(info.name), country: info.country, registry: info.registry, allocated: info.allocated,
    announced: ov?.data?.announced ?? null, prefixes: { v4: v4.length, v6: prefixes.length - v4.length, v4Addresses: addresses },
    backbone: TIER1.has(asn),
    upstream: ups, downstream: nb.down, neighbours: nb.peers,
    company: company ? { q: qid(company["e"]?.value), name: named(company, "eLabel") } : null,
    owners: chain.filter((x, i, a) => a.findIndex((y) => y.q === x.q) === i).slice(0, 20),
    source: "registration from Team Cymru; announced address space and overview from RIPEstat; neighbours from RIPEstat (seen in public routing tables); owners from Wikidata",
  };
}

export async function companyEntity(q: string) {
  const one = (p: string) => `OPTIONAL { wd:${q} wdt:${p} ?${p}. }`;
  const [facts, owners, subs, ownerOf, holders] = await Promise.all([
    sparql(`SELECT ?label ?desc ?site ?inception ?employees ?cc ?countryLabel ?hqLabel ?industryLabel ?exchangeLabel ?ticker ?ceoLabel ?founderLabel ?founder ?ceo ?article WHERE {
      wd:${q} rdfs:label ?label. FILTER(LANG(?label) = "en")
      OPTIONAL { wd:${q} schema:description ?desc. FILTER(LANG(?desc) = "en") }
      OPTIONAL { wd:${q} wdt:P856 ?site } OPTIONAL { wd:${q} wdt:P571 ?inception } OPTIONAL { wd:${q} wdt:P1128 ?employees }
      OPTIONAL { wd:${q} wdt:P17 ?country. ?country wdt:P297 ?cc } OPTIONAL { wd:${q} wdt:P159 ?hq } OPTIONAL { wd:${q} wdt:P452 ?industry }
      OPTIONAL { wd:${q} p:P414 ?ex. ?ex ps:P414 ?exchange. OPTIONAL { ?ex pq:P249 ?ticker } }
      OPTIONAL { wd:${q} wdt:P169 ?ceo } OPTIONAL { wd:${q} wdt:P112 ?founder }
      OPTIONAL { ?article schema:about wd:${q}; schema:isPartOf <https://en.wikipedia.org/> }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } LIMIT 80`, 12_000).catch(() => []),
    sparql(`SELECT ?a ?aLabel ?b ?bLabel ?bc ?human ?state WHERE { wd:${q} (wdt:P749|wdt:P127)* ?a. ?a (wdt:P749|wdt:P127) ?b. FILTER(?a != ?b) OPTIONAL { ?b wdt:P17 ?k. ?k wdt:P297 ?bc } BIND(EXISTS { ?b wdt:P31 wd:Q5 } AS ?human) BIND(EXISTS { ?b wdt:P31/wdt:P279* wd:Q7275 } AS ?state) SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } LIMIT 120`, 12_000).catch(() => []),
    sparql(`SELECT DISTINCT ?s ?sLabel ?sc ?n WHERE { { ?s wdt:P749 wd:${q} } UNION { wd:${q} wdt:P355 ?s } OPTIONAL { ?s wdt:P17 ?k. ?k wdt:P297 ?sc } OPTIONAL { ?s wikibase:sitelinks ?n } SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } ORDER BY DESC(?n) LIMIT 40`, 12_000).catch(() => []),
    sparql(`SELECT DISTINCT ?s ?sLabel ?sc ?n WHERE { { wd:${q} wdt:P1830 ?s } UNION { ?s wdt:P127 wd:${q} } OPTIONAL { ?s wdt:P17 ?k. ?k wdt:P297 ?sc } OPTIONAL { ?s wikibase:sitelinks ?n } SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } ORDER BY DESC(?n) LIMIT 40`, 12_000).catch(() => []),
    sparql(`SELECT ?o ?oLabel ?share ?oc WHERE { wd:${q} p:P127 ?st. ?st ps:P127 ?o. OPTIONAL { ?st pq:P1107 ?share } OPTIONAL { ?o wdt:P17 ?k. ?k wdt:P297 ?oc } SERVICE wikibase:label { bd:serviceParam wikibase:language "en" } } LIMIT 40`, 12_000).catch(() => []),
  ]);
  if (!facts.length) throw new Error("no record for that name");
  const first = facts[0]!;
  const all = (k: string) => [...new Set(facts.map((b) => named(b, k)).filter((x): x is string => !!x))];
  const site = first["site"]?.value ?? null;
  const host = site ? hostOf(site) : null;
  const origin = host ? await originOf(host).catch(() => null) : null;
  const hosting = origin ? { ip: origin.ip, ...(await asInfo(origin.asn)) } : null;
  const ticker = facts.find((b) => b["ticker"]?.value);
  const employees = facts.map((b) => Number(b["employees"]?.value)).filter((n) => Number.isFinite(n) && n > 0);
  const person = (b: Record<string, { value: string } | undefined>, k: string, c: string) => ({ q: qid(b[k]?.value), name: named(b, `${k}Label`)!, country: b[c]?.value ?? null });
  return {
    kind: "company" as const,
    q, name: first["label"]!.value, description: first["desc"]?.value ?? null,
    country: first["cc"]?.value ?? null, website: site, host,
    founded: first["inception"]?.value?.slice(0, 10) ?? null,
    employees: employees.length ? Math.max(...employees) : null,
    headquarters: all("hqLabel")[0] ?? null, industries: all("industryLabel").slice(0, 6),
    listings: [...new Set(facts.map((b) => named(b, "exchangeLabel")).filter(Boolean))].slice(0, 4) as string[], ticker: ticker?.["ticker"]?.value ?? null,
    leaders: [...new Map(facts.filter((b) => named(b, "ceoLabel")).map((b) => [b["ceo"]!.value, { q: qid(b["ceo"]?.value), name: named(b, "ceoLabel")!, role: "chief executive" }])).values()].slice(0, 3),
    founders: [...new Map(facts.filter((b) => named(b, "founderLabel")).map((b) => [b["founder"]!.value, { q: qid(b["founder"]?.value), name: named(b, "founderLabel")! }])).values()].slice(0, 6),
    wikipedia: first["article"]?.value ?? null,
    holders: holders.filter((b) => named(b, "oLabel")).map((b) => ({ ...person(b, "o", "oc"), share: b["share"]?.value ? Number(b["share"].value) : null })).sort((a, b) => (b.share ?? -1) - (a.share ?? -1)).slice(0, 20),
    chain: owners.filter((b) => named(b, "bLabel") && named(b, "aLabel")).map((b) => ({ from: { q: qid(b["a"]?.value), name: named(b, "aLabel")! }, to: { q: qid(b["b"]?.value), name: named(b, "bLabel")!, country: b["bc"]?.value ?? null, what: b["human"]?.value === "true" ? "person" : b["state"]?.value === "true" ? "state" : "organisation" } })).slice(0, 60),
    subsidiaries: subs.filter((b) => named(b, "sLabel")).map((b) => person(b, "s", "sc")).slice(0, 30),
    ownsStakes: ownerOf.filter((b) => named(b, "sLabel")).map((b) => person(b, "s", "sc")).slice(0, 30),
    hosting,
    source: "Wikidata (the free knowledge base anyone can check and correct); the website's network from public DNS and Team Cymru's routing table",
  };
}
