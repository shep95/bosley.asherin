import { useFeed } from "../api";
import { placeName } from "../catalog";
import { flag, int } from "../format";
import { Kpi, LiveBadge, Panel, Skeleton, SortTable, Unavailable, type Column } from "../kit";
import { toCompany, toCountry, toInfra, toNetwork } from "../links";
import { useSearchParams } from "../nav";
import { useBrief } from "../report";
import type { companyEntity, networkEntity } from "../server/entity";

type Net = Awaited<ReturnType<typeof networkEntity>>;
type Co = Awaited<ReturnType<typeof companyEntity>>;
type Lean = { op: string; nations: number; gov: number; registered: string | null; nationList: string[] };
type World = { hosting: Lean[]; dns: Lean[]; mail: Lean[] };

const Fact = ({ k, v }: { k: string; v: React.ReactNode }) => (v == null || v === "" ? null : (<div className="infra-row"><dt>{k}</dt><dd>{v}</dd></div>));
const Place = ({ cc }: { cc: string | null }) => (cc ? <a className="hover:underline" href={toCountry(cc)}>{flag(cc)} {placeName(cc)}</a> : <>–</>);
const Who = ({ q, name }: { q: string | null; name: string }) => (q ? <a className="hover:underline" href={toCompany(q)}>{name}</a> : <>{name}</>);

export default function Entity() {
  const [params] = useSearchParams();
  const as = (params.get("as") ?? "").replace(/\D/g, "");
  const q = (params.get("q") ?? "").toUpperCase();
  if (as) return <Network asn={as} />;
  if (/^Q\d+$/.test(q)) return <Company q={q} />;
  return (
    <Panel i={1} title="Choose a name" sub="Every network and company on the desk opens here. Open one from the infra map, the government sites desk, or a country's file.">
      <ul className="grid gap-2 text-[13.5px]">
        <li><a className="hover:underline" href={toNetwork(13335)}>Cloudflare network (AS13335)</a></li>
        <li><a className="hover:underline" href={toNetwork(16509)}>Amazon network (AS16509)</a></li>
        <li><a className="hover:underline" href={toCompany("Q95")}>Google (Q95)</a></li>
      </ul>
    </Panel>
  );
}

function Network({ asn }: { asn: string }) {
  const feed = useFeed<Net>("entity", { as: asn });
  const world = useFeed<World>("infraworld");
  const d = feed.data?.data;
  const w = world.data?.data;
  const leanOn = d && w ? (["hosting", "dns", "mail"] as const).map((k) => ({ k, x: w[k].find((l) => l.op === d.operator || l.op === d.name) })).filter((r) => r.x) : [];
  useBrief(d ? {
    subject: `${d.name}, network AS${d.asn}`,
    findings: [
      `Registered in ${d.country ? placeName(d.country) : "an unknown country"} with ${d.registry ?? "an unknown registry"}${d.allocated ? ` since ${d.allocated}` : ""}.`,
      `Announces ${d.prefixes.v4} IPv4 and ${d.prefixes.v6} IPv6 blocks (${int(d.prefixes.v4Addresses)} IPv4 addresses).`,
      d.upstream.length ? `Seen upstream of it: ${d.upstream.slice(0, 5).map((u) => `${u.name} (AS${u.asn}, ${u.country ?? "?"})`).join(", ")}.` : "No upstream seen in public routing tables; it may be a backbone.",
      d.owners.length ? `Owners on record: ${d.owners.slice(0, 6).map((o) => o.name).join(", ")}.` : "No owner on record in Wikidata.",
      ...leanOn.map((r) => `Relied on by ${r.x!.nations} governments mapped so far for ${r.k === "hosting" ? "hosting" : r.k === "dns" ? "names" : "mail"}.`),
    ],
    limits: ["Neighbours are those seen in public routing tables by RIPE's collectors; private links are not visible.", "Owners are those Wikidata records; a missing owner means no record, not no owner."],
  } : null);
  const ups: Column<Net["upstream"][number]>[] = [
    { key: "n", label: "Network", sort: (r) => r.name, value: (r) => `${r.name} (AS${r.asn})`, render: (r) => <a className="hover:underline" href={toNetwork(r.asn)}>{r.name} <span className="font-mono text-[12px] text-foreground/60">AS{r.asn}</span></a> },
    { key: "c", label: "Registered", sort: (r) => r.country ?? "~", value: (r) => r.country, render: (r) => <Place cc={r.country} /> },
    { key: "p", label: "Seen strength", right: true, sort: (r) => r.power, render: (r) => <span className="font-mono">{r.power}</span> },
    { key: "b", label: "Backbone", sort: (r) => (r.backbone ? 1 : 0), value: (r) => (r.backbone ? "yes" : "no"), render: (r) => <span className="font-mono text-[12px]">{r.backbone ? "yes" : "–"}</span> },
  ];
  if (feed.error) return <Unavailable error={feed.error} onRetry={feed.refetch} />;
  if (!d) return <Skeleton rows={12} className="srf-card srf-pad" />;
  return (
    <>
      <section className="srf-kpis" aria-label="summary">
        <Kpi i={1} label="Network" value={`AS${d.asn}`} foot={d.name} />
        <Kpi i={2} label="IPv4 addresses" value={int(d.prefixes.v4Addresses)} foot={`${d.prefixes.v4} IPv4 · ${d.prefixes.v6} IPv6 blocks`} />
        <Kpi i={3} label="Networks below it" value={int(d.downstream)} foot={`${d.neighbours} neighbours seen in all`} />
        <Kpi i={4} label="Governments relying on it" value={leanOn.find((r) => r.k === "hosting")?.x?.nations ?? "–"} foot="for hosting, among nations mapped" />
      </section>
      <div className="grid gap-[18px] lg:grid-cols-2 items-start">
        <Panel i={2} className="min-w-0" title={d.name} sub="Registration and routing, as public records state it." actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} label="read" />}>
          <dl className="infra">
            <Fact k="number" v={`AS${d.asn}`} />
            <Fact k="holder" v={d.holder} />
            <Fact k="operator" v={d.operator !== d.name ? d.operator : null} />
            <Fact k="registered in" v={<Place cc={d.country} />} />
            <Fact k="registry" v={d.registry} />
            <Fact k="allocated" v={d.allocated} />
            <Fact k="announced now" v={d.announced == null ? null : d.announced ? "yes" : "no"} />
            <Fact k="backbone" v={d.backbone ? "yes, carries traffic without paying anyone upstream" : null} />
            <Fact k="company" v={d.company ? <Who q={d.company.q} name={d.company.name ?? d.company.q ?? ""} /> : null} />
          </dl>
        </Panel>
        <Panel i={3} className="min-w-0" title="Who owns it" sub="Parents and owners on record, followed upward until the record stops.">
          {d.owners.length ? (
            <ul className="grid gap-1 text-[13.5px]">{d.owners.map((o) => <li key={o.q ?? o.name}><Who q={o.q} name={o.name} /> <span className="font-mono text-[12px] text-foreground/60">{o.what}{o.country ? ` · ${o.country}` : ""}</span></li>)}</ul>
          ) : <p className="text-[13px] text-foreground/60">No owner on record in Wikidata for this network. i don't know who owns it beyond the holder name above.</p>}
          {leanOn.length > 0 && w && (
            <>
              <p className="eyebrow mt-5 mb-2">governments leaning on it</p>
              {leanOn.map((r) => <p key={r.k} className="text-[12.5px] text-foreground/75">{r.k === "hosting" ? "hosting" : r.k === "dns" ? "names" : "mail"}: {r.x!.nationList.map((cc, i) => <span key={cc}>{i ? ", " : ""}<a className="hover:underline" href={toInfra(cc)}>{placeName(cc)}</a></span>)}</p>)}
            </>
          )}
        </Panel>
      </div>
      <Panel i={4} title="What carries it" sub="Networks seen directly upstream in public routing tables, strongest first.">
        {d.upstream.length ? <SortTable rows={d.upstream} columns={ups} rowKey={(r) => String(r.asn)} initial={{ key: "p", dir: -1 }} exportName={`AS${d.asn} upstream networks`} exportSource={d.source} /> : <p className="text-[13px] text-foreground/60">No upstream seen. Networks with none are usually backbones themselves.</p>}
      </Panel>
      <p className="mt-4 text-[12px] leading-relaxed text-foreground/60">Sources: {d.source}.</p>
    </>
  );
}

function Company({ q }: { q: string }) {
  const feed = useFeed<Co>("entity", { q });
  const d = feed.data?.data;
  useBrief(d ? {
    subject: `${d.name}, ${d.description ?? "company"}`,
    findings: [
      `Based in ${d.country ? placeName(d.country) : "an unknown country"}${d.founded ? `, founded ${d.founded}` : ""}${d.employees ? `, about ${int(d.employees)} employees` : ""}.`,
      d.holders.length ? `Largest holders on record: ${d.holders.slice(0, 6).map((h) => `${h.name}${h.share != null ? ` (${Math.round(h.share * 1000) / 10}%)` : ""}`).join(", ")}.` : "No holder on record.",
      d.chain.length ? `Ownership chain reaches: ${[...new Set(d.chain.map((c) => c.to.name))].slice(0, 6).join(", ")}.` : "",
      d.subsidiaries.length ? `${d.subsidiaries.length} subsidiaries on record.` : "",
      d.hosting ? `Its website ${d.host} answers from ${d.hosting.name} (AS${d.hosting.asn}), registered in ${d.hosting.country ?? "?"}.` : "",
    ].filter(Boolean),
    limits: ["Facts, owners and subsidiaries are those in Wikidata; anyone can check and correct them, and a missing entry means no record, not none.", "Shares are as recorded with their own dates; they may be out of date."],
  } : null);
  type P = { q: string | null; name: string; country: string | null };
  const people: Column<P>[] = [
    { key: "n", label: "Name", sort: (r) => r.name, render: (r) => <Who q={r.q} name={r.name} /> },
    { key: "c", label: "Country", sort: (r) => r.country ?? "~", value: (r) => r.country, render: (r) => <Place cc={r.country} /> },
  ];
  type H = P & { share: number | null };
  const holders: Column<H>[] = [...(people as Column<H>[]), { key: "s", label: "Share", right: true, sort: (r) => r.share ?? -1, value: (r) => (r.share == null ? null : Math.round(r.share * 10000) / 100), render: (r) => <span className="font-mono">{r.share == null ? "–" : `${Math.round(r.share * 1000) / 10}%`}</span> }];
  if (feed.error) return <Unavailable error={feed.error} onRetry={feed.refetch} />;
  if (!d) return <Skeleton rows={12} className="srf-card srf-pad" />;
  return (
    <>
      <section className="srf-kpis" aria-label="summary">
        <Kpi i={1} label="Company" value={d.name} foot={d.description ?? ""} />
        <Kpi i={2} label="Holders on record" value={`${d.holders.length}`} foot={d.holders[0] ? `largest: ${d.holders[0].name}` : "none recorded"} />
        <Kpi i={3} label="Subsidiaries" value={`${d.subsidiaries.length}`} foot={`and ${d.ownsStakes.length} stakes held`} />
        <Kpi i={4} label="Website hosted on" value={d.hosting ? `AS${d.hosting.asn}` : "–"} foot={d.hosting?.name ?? "not placed"} />
      </section>
      <div className="grid gap-[18px] lg:grid-cols-2 items-start">
        <Panel i={2} className="min-w-0" title={d.name} sub="As Wikidata records it." actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} label="read" />}>
          <dl className="infra">
            <Fact k="country" v={d.country ? <Place cc={d.country} /> : null} />
            <Fact k="website" v={d.website ? <a className="hover:underline" href={d.website} rel="noopener noreferrer">{d.host ?? d.website}</a> : null} />
            <Fact k="founded" v={d.founded} />
            <Fact k="employees" v={d.employees ? int(d.employees) : null} />
            <Fact k="listed on" v={d.listings.length ? `${d.listings.join(", ")}${d.ticker ? ` · ${d.ticker}` : ""}` : null} />
            <Fact k="led by" v={d.leaders.length ? d.leaders.map((l, i) => <span key={l.name}>{i ? ", " : ""}<Who q={l.q} name={l.name} /></span>) : null} />
            <Fact k="founded by" v={d.founders.length ? d.founders.map((l, i) => <span key={l.name}>{i ? ", " : ""}<Who q={l.q} name={l.name} /></span>) : null} />
            <Fact k="hosted on" v={d.hosting ? <a className="hover:underline" href={toNetwork(d.hosting.asn)}>{d.hosting.name} (AS{d.hosting.asn}, {d.hosting.country ?? "?"})</a> : null} />
            <Fact k="record" v={<a className="hover:underline" href={`https://www.wikidata.org/wiki/${q}`} rel="noopener noreferrer">wikidata {q}</a>} />
            <Fact k="article" v={d.wikipedia ? <a className="hover:underline" href={d.wikipedia} rel="noopener noreferrer">wikipedia</a> : null} />
          </dl>
        </Panel>
        <Panel i={3} className="min-w-0" title="Who owns it, all the way up" sub="Each step of parent and owner on record, until the record stops.">
          {d.chain.length ? (
            <ul className="grid gap-1 font-mono text-[12px] text-foreground/75">{d.chain.map((c, i) => <li key={i}><Who q={c.from.q} name={c.from.name} />  ›  <Who q={c.to.q} name={c.to.name} /> <span className="text-foreground/60">{c.to.what}{c.to.country ? ` · ${c.to.country}` : ""}</span></li>)}</ul>
          ) : <p className="text-[13px] text-foreground/60">No parent or owner on record. i don't know who owns it beyond the holders listed below, if any.</p>}
        </Panel>
      </div>
      {d.holders.length > 0 && <Panel i={4} title="Holders" sub="Owners on record, with the share where one is recorded."><SortTable rows={d.holders} columns={holders} rowKey={(r) => r.q ?? r.name} initial={{ key: "s", dir: -1 }} exportName={`${d.name} holders`} exportSource={d.source} /></Panel>}
      <div className="grid gap-[18px] lg:grid-cols-2 items-start">
        {d.subsidiaries.length > 0 && <Panel i={5} className="min-w-0" title="What it owns" sub="Subsidiaries on record."><SortTable rows={d.subsidiaries} columns={people} rowKey={(r) => r.q ?? r.name} initial={{ key: "n", dir: 1 }} page={15} exportName={`${d.name} subsidiaries`} exportSource={d.source} /></Panel>}
        {d.ownsStakes.length > 0 && <Panel i={6} className="min-w-0" title="Stakes it holds" sub="Organisations recording it as an owner."><SortTable rows={d.ownsStakes} columns={people} rowKey={(r) => r.q ?? r.name} initial={{ key: "n", dir: 1 }} page={15} exportName={`${d.name} stakes`} exportSource={d.source} /></Panel>}
      </div>
      <p className="mt-4 text-[12px] leading-relaxed text-foreground/60">Sources: {d.source}.</p>
    </>
  );
}
