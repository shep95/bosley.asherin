import { possessive } from "../rank";
import { useEffect, useMemo, useState } from "react";
import { useFeed } from "../api";
import { COUNTRIES, placeName } from "../catalog";
import { ago, flag, int } from "../format";
import { BarList, Kpi, LiveBadge, Panel, Skeleton, SortTable, Unavailable, useWidth, type Column } from "../kit";
import { toCompany, toCountry, toGov, toNetwork } from "../links";
import { useSearchParams } from "../nav";
import { useBrief } from "../report";
import type { InfraDns, InfraEdge, InfraMap, InfraNode } from "../server/infra";

type World = { mapped: number; empty: number; withDns: number; govSites: number; govAbroad: number; oldest: string | null; newest: string | null; hosting: Lean[]; jurisdictions: { country: string; gov: number; nations: number }[]; dns: Lean[]; mail: Lean[]; nations: Nation[]; source: string };
type Lean = { op: string; nations: number; gov: number; registered: string | null; nationList: string[] };
type Nation = { country: string; at: string; gov: number; abroad: number; share: number | null; host: string | null; dns: string | null; mail: string | null; dnsAt: string | null };

const HOME = "#879A39", ABROAD = "#DA702C", SPINE = "#8B7EC8", MUTE = "#878580";
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const pc = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const asnOf = (id: string) => Number(id.replace(/^as:/, ""));

/**
 * The first read of a nation takes about half a minute and arrives in one
 * answer, so the steps are shown as they are usually reached, with the time
 * so far: the reader sees work, not a blank.
 */
function ReadProgress({ name }: { name: string }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = window.setInterval(() => setT(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => window.clearInterval(id);
  }, []);
  const steps = [
    { at: 0, label: "government sites and best-known companies" },
    { at: 4, label: "their DNS: who answers for each name" },
    { at: 10, label: "the networks that host them (routing tables)" },
    { at: 17, label: "the networks that carry those, to the backbones" },
    { at: 23, label: "who owns each network (registry records)" },
  ];
  const done = steps.filter((x) => t >= x.at).length;
  return (
    <div className="mb-3" role="status" aria-live="polite">
      <p className="text-[12.5px] text-foreground/70">Reading {name} · {t}s <span className="text-foreground/50">(a first read usually takes 20–40 s, then it is instant; the steps below are marked at their usual times, not measured)</span></p>
      <ol className="infra-steps">
        {steps.map((x, k) => (
          <li key={x.label} className={k < done - 1 ? "is-done" : k === done - 1 ? "is-now" : undefined}>{x.label}</li>
        ))}
      </ol>
    </div>
  );
}

export default function Infra() {
  const [params, setParams] = useSearchParams();
  const world = params.get("view") === "world";
  const set = (next: Record<string, string>) => { const p = new URLSearchParams(params); for (const [k, v] of Object.entries(next)) v ? p.set(k, v) : p.delete(k); setParams(p); };
  // opening the desk lets the crawl map one more nation for the world view
  useEffect(() => { void fetch("/api/desk", { method: "POST", keepalive: true }).catch(() => null); }, []);
  return (
    <>
      <div className="srf-seg mb-5 w-fit" role="group" aria-label="view">
        <button type="button" aria-pressed={!world} onClick={() => set({ view: "" })}>One nation</button>
        <button type="button" aria-pressed={world} onClick={() => set({ view: "world" })}>The world</button>
      </div>
      {world ? <WorldView open={(c) => set({ view: "", country: c })} /> : <Nation iso={(params.get("country") ?? "US").toUpperCase()} pick={(c) => set({ country: c })} />}
    </>
  );
}

/* ------------------------------------------------------------ one nation */

function Nation({ iso, pick }: { iso: string; pick: (c: string) => void }) {
  const c = COUNTRIES.find((x) => x.iso2 === iso) ?? COUNTRIES.find((x) => x.iso2 === "US")!;
  const feed = useFeed<InfraMap>("infra", { country: c.iso2 });
  const names = useFeed<InfraDns>("infradns", { country: c.iso2 });
  const d = feed.data?.data;
  const nd = names.data?.data;
  const [on, setOn] = useState<string | null>(null);
  const [box, width] = useWidth<HTMLDivElement>();

  const g = useMemo(() => {
    if (!d) return null;
    const byId = new Map(d.nodes.map((n) => [n.id, n]));
    const out = new Map<string, InfraEdge[]>();
    for (const e of d.edges) out.set(e.from, [...(out.get(e.from) ?? []), e]);
    for (const l of out.values()) l.sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0));
    const hostOf = (site: string) => out.get(site)?.find((e) => e.kind === "hosted on")?.to ?? null;
    const sitesOn = new Map<string, InfraNode[]>();
    for (const n of d.nodes) if (n.kind === "site") { const h = hostOf(n.id); if (h) sitesOn.set(h, [...(sitesOn.get(h) ?? []), n]); }
    const route = (net: string) => {
      const path: InfraNode[] = [];
      const seen = new Set<string>();
      let at: string | undefined = out.get(net)?.find((e) => e.kind === "carried by")?.to;
      while (at && !seen.has(at) && path.length < 5) {
        seen.add(at);
        const n = byId.get(at);
        if (!n) break;
        path.push(n);
        if (n.backbone) break;
        at = out.get(at)?.find((e) => e.kind === "carried by")?.to;
      }
      return path;
    };
    const owners = (id: string) => {
      const chains: InfraNode[][] = [];
      const walk = (at: string, path: InfraNode[], seen: Set<string>) => {
        const next = (out.get(at) ?? []).filter((e) => e.kind === "owned by" && !seen.has(e.to));
        if (!next.length || path.length >= 4) { if (path.length) chains.push(path); return; }
        for (const e of next.slice(0, 3)) { const n = byId.get(e.to); if (n) walk(e.to, [...path, n], new Set([...seen, e.to])); }
      };
      walk(id, [], new Set([id]));
      return chains.slice(0, 4);
    };
    const hosts = [...sitesOn.entries()].sort((a, b) => b[1].length - a[1].length);
    const ops = new Map<string, { op: string; sites: number; gov: number; nets: string[]; country: string | null }>();
    for (const [net, list] of hosts) {
      const n = byId.get(net)!;
      const k = n.operator ?? n.label;
      const o = ops.get(k) ?? { op: k, sites: 0, gov: 0, nets: [], country: n.country };
      o.sites += list.length; o.gov += list.filter((s) => s.group === "gov").length; o.nets.push(net);
      ops.set(k, o);
    }
    const regs = new Map<string, number>();
    for (const [net, list] of hosts) { const cc = byId.get(net)?.country; if (cc) regs.set(cc, (regs.get(cc) ?? 0) + list.length); }
    return { byId, out, sitesOn, hosts, route, owners, ops: [...ops.values()].sort((a, b) => b.sites - a.sites), regs: [...regs.entries()].sort((a, b) => b[1] - a[1]) };
  }, [d]);

  useBrief(d ? {
    subject: `What ${possessive(c.name)} government and companies stand on online`,
    findings: [
      `${d.counts.govAbroad} of ${d.counts.govPlaced} government sites (${pc(d.counts.govAbroad, d.counts.govPlaced)}) answer from networks registered outside ${c.name}.`,
      ...(g ? [`The operators hosting the most sites: ${g.ops.slice(0, 5).map((o) => `${o.op} (${o.sites})`).join(", ")}.`] : []),
      ...(nd ? [`${nd.counts.dnsAbroad} of ${nd.counts.dnsRead} zones have their names answered by providers registered abroad; ${nd.counts.mailAbroad} of ${nd.counts.mailRead} have their mail taken by providers registered abroad.`, `Largest name providers: ${nd.dns.slice(0, 4).map((x) => `${x.name} (${x.zones})`).join(", ")}. Largest mail providers: ${nd.mail.slice(0, 4).map((x) => `${x.name} (${x.zones})`).join(", ")}.`] : []),
      `Every hosting chain ends in ${d.counts.backbones} backbone network${d.counts.backbones === 1 ? "" : "s"}.`,
    ],
    limits: [
      "Government sites are those seen in urlscan.io's public scans in the last thirty days; a site no one scanned is not here. Companies are the forty Wikidata documents most widely.",
      "'Registered in' is where a network's number is registered, not where every machine sits.",
      "'Carried by' shows the two networks most often seen directly upstream; networks that swap traffic as equals are not drawn.",
      "Owners are those Wikidata records; for listed companies that means the largest known holders, not all of them.",
    ],
  } : null);

  const tone = (n: InfraNode) => (n.backbone ? SPINE : n.country === c.iso2 ? HOME : ABROAD);
  const ROW = 27;
  const cols = useMemo(() => {
    if (!g || !d) return null;
    const first = g.hosts.slice(0, 14).map(([id]) => id);
    const carriers = new Set<string>(), spines = new Set<string>();
    const walk = (id: string, depth: number) => { for (const e of g.out.get(id) ?? []) if (e.kind === "carried by") { const n = g.byId.get(e.to); if (!n || first.includes(e.to)) continue; (n.backbone ? spines : carriers).add(e.to); if (!n.backbone && depth < 3) walk(e.to, depth + 1); } };
    first.forEach((id) => walk(id, 0));
    return [first, [...carriers].slice(0, 16), [...spines]];
  }, [g, d]);
  const lit = useMemo(() => {
    if (!on || !g) return null;
    const s = new Set([on]);
    const down = (id: string) => { for (const e of g.out.get(id) ?? []) if (e.kind === "carried by" && !s.has(e.to)) { s.add(e.to); down(e.to); } };
    down(on);
    return s;
  }, [on, g]);

  const X = [0, 0.42, 0.72].map((f) => Math.round(f * width));
  const CH = [Math.max(16, Math.floor((X[1]! - 30) / 7.2)), Math.max(12, Math.floor((X[2]! - X[1]! - 30) / 7.2)), Math.max(12, Math.floor((width - X[2]! - 16) / 7.2))];
  const tall = cols ? Math.max(...cols.map((x) => x.length), 1) * ROW + 30 : 0;
  const pos = new Map<string, { x: number; y: number; col: number }>();
  cols?.forEach((col, ci) => col.forEach((id, i) => pos.set(id, { x: X[ci]!, y: 30 + ((i + 0.5) * (tall - 30)) / col.length, col: ci })));
  const labelOf = (id: string, col: number) => { const n = g!.byId.get(id)!; return col === 0 ? `${n.label} · ${g!.sitesOn.get(id)?.length ?? 0}` : n.label; };

  type SiteRow = { n: InfraNode; net: InfraNode | null; path: InfraNode[] };
  const siteRows: SiteRow[] = useMemo(() => (g && d ? d.nodes.filter((n) => n.kind === "site").map((n) => { const h = g.out.get(n.id)?.find((e) => e.kind === "hosted on")?.to; const net = h ? g.byId.get(h) ?? null : null; return { n, net, path: h ? g.route(h) : [] }; }) : []), [g, d]);
  const siteCols: Column<SiteRow>[] = [
    { key: "site", label: "Site", sort: (r) => r.n.host ?? r.n.label, value: (r) => r.n.host ?? r.n.label, render: (r) => (<span className="block min-w-[200px]"><a className="hover:underline" href={r.n.group === "gov" ? toGov(c.iso2, r.n.host) : r.n.q ? toCompany(r.n.q) : `https://${r.n.host}`}>{r.n.label}</a>{r.n.label !== r.n.host && <span className="block font-mono text-[11px] text-foreground/60">{r.n.host}</span>}</span>) },
    { key: "kind", label: "Kind", sort: (r) => r.n.group ?? "", render: (r) => <span className="font-mono text-[12px]">{r.n.group === "gov" ? "government" : "company"}</span> },
    { key: "net", label: "Hosted on", sort: (r) => r.net?.label ?? "~", value: (r) => (r.net ? `${r.net.label} (${r.net.id.replace("as:", "AS")})` : null), render: (r) => (r.net ? <a className="hover:underline" style={{ color: tone(r.net) }} href={toNetwork(asnOf(r.net.id))}>{r.net.label}</a> : <span className="text-foreground/60">not placed</span>) },
    { key: "reg", label: "Registered", sort: (r) => r.net?.country ?? "~", value: (r) => r.net?.country ?? null, render: (r) => <span className="font-mono text-[12px]">{r.net?.country ? `${flag(r.net.country)} ${r.net.country}` : "–"}</span> },
    { key: "route", label: "Carried by, to a backbone", sort: (r) => r.path.length, value: (r) => r.path.map((n) => `${n.label} (${n.country ?? "?"})`).join(" > ") || null, render: (r) => <span className="font-mono text-[11.5px] text-foreground/75">{r.path.map((n) => n.label).join(" › ") || "–"}</span> },
  ];
  type ZoneRow = InfraDns["zones"][number];
  const prov = (kind: "dns" | "mail", key: string | null) => (key && nd ? nd[kind].find((x) => x.key === key) ?? null : null);
  const zoneCols: Column<ZoneRow>[] = [
    { key: "zone", label: "Zone", sort: (r) => r.zone, render: (r) => <span className="font-mono text-[12.5px]">{r.zone}</span> },
    { key: "kind", label: "Kind", sort: (r) => r.group, render: (r) => <span className="font-mono text-[12px]">{r.group === "gov" ? "government" : "company"}</span> },
    { key: "dns", label: "Names answered by", sort: (r) => prov("dns", r.dns)?.name ?? "~", value: (r) => { const p = prov("dns", r.dns); return p ? `${p.name}${p.country ? ` (${p.country})` : ""}` : null; }, render: (r) => { const p = prov("dns", r.dns); return p ? <span>{p.asn ? <a className="hover:underline" href={toNetwork(p.asn)}>{p.name}</a> : p.name} <span className="font-mono text-[11px] text-foreground/60">{p.country ?? ""}</span></span> : <span className="text-foreground/60">none on record</span>; } },
    { key: "mail", label: "Mail taken by", sort: (r) => prov("mail", r.mail)?.name ?? "~", value: (r) => { const p = prov("mail", r.mail); return p ? `${p.name}${p.country ? ` (${p.country})` : ""}` : null; }, render: (r) => { const p = prov("mail", r.mail); return p ? <span>{p.asn ? <a className="hover:underline" href={toNetwork(p.asn)}>{p.name}</a> : p.name} <span className="font-mono text-[11px] text-foreground/60">{p.country ?? ""}</span></span> : <span className="text-foreground/60">no mail server</span>; } },
    { key: "ns", label: "Name servers", sort: (r) => r.nsHosts[0] ?? "~", value: (r) => r.nsHosts.join(" "), render: (r) => <span className="font-mono text-[11px] text-foreground/60 break-all">{r.nsHosts.slice(0, 2).join(" ")}</span> },
  ];

  return (
    <>
      <section className="srf-kpis" aria-label="summary">
        <Kpi i={1} label="Sites mapped" value={d ? int(d.counts.sites) : "–"} foot={d ? `${d.counts.gov} government, ${d.counts.companies} companies` : "government and best-known companies"} />
        <Kpi i={2} label="Government hosted abroad" value={d ? pc(d.counts.govAbroad, d.counts.govPlaced) : "–"} foot={d ? `${d.counts.govAbroad} of ${d.counts.govPlaced} sites, on networks registered outside ${c.name}` : ""} />
        <Kpi i={3} label="Names answered abroad" value={nd ? pc(nd.counts.dnsAbroad, nd.counts.dnsRead) : "–"} foot={nd ? `${nd.counts.dnsAbroad} of ${nd.counts.dnsRead} zones` : "reading name servers"} />
        <Kpi i={4} label="Mail taken abroad" value={nd ? pc(nd.counts.mailAbroad, nd.counts.mailRead) : "–"} foot={nd ? `${nd.counts.mailAbroad} of ${nd.counts.mailRead} zones that take mail` : "reading mail servers"} />
      </section>

      <Panel i={2} title="What it all stands on" sub={`${possessive(c.name)} host networks, the networks that carry them, and the backbones at the end. Choose a network to trace it; open it for everything on record.`} actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} label="read" />}>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <label className="srf-search">
            <span className="srf-sr">Country</span>
            <select value={c.iso2} onChange={(e) => { setOn(null); pick(e.target.value); }}>
              {COUNTRIES.map((x) => <option key={x.iso2} value={x.iso2} className="bg-[#100F0F]">{flag(x.iso2)} {x.name}</option>)}
            </select>
          </label>
          <a className="srf-chip !h-8 !text-[12px]" href={toCountry(c.iso2)}>{possessive(c.name)} file</a>
          <ul className="infra-key">
            <li><i className="k-home" />registered in {c.name}</li>
            <li><i className="k-abroad" />registered abroad</li>
            <li><i className="k-spine" />backbone</li>
          </ul>
          {on && <button type="button" className="srf-chip !h-7 !text-[12px]" onClick={() => setOn(null)}>Show everything</button>}
        </div>
        <div ref={box}>
          {g && d && cols ? (
            width >= 720 ? (
              <svg width={width} height={tall} role="img" aria-label={`dependency map for ${c.name}`} className="infra-map">
                {["host network · sites", "carried by", "backbones"].map((t, i) => (cols[i]!.length ? <text key={t} x={X[i]! + 14} y={12} className="infra-head">{t}</text> : null))}
                {d.edges.filter((e) => e.kind === "carried by").map((e) => {
                  const a = pos.get(e.from), b = pos.get(e.to);
                  if (!a || !b || a.col >= b.col) return null;
                  const x1 = a.x + 14 + Math.min(labelOf(e.from, a.col).length, CH[a.col]!) * 7.2 + 6, x2 = b.x + 4, mid = (x1 + x2) / 2;
                  const hot = lit ? lit.has(e.from) && lit.has(e.to) : false;
                  return <path key={`${e.from}>${e.to}`} d={`M${x1},${a.y}C${mid},${a.y} ${mid},${b.y} ${x2},${b.y}`} className={`infra-line${hot ? " is-hot" : lit ? " is-dim" : ""}`} />;
                })}
                {cols.flatMap((col, ci) => col.map((id) => {
                  const p = pos.get(id)!;
                  const n = g.byId.get(id)!;
                  return (
                    <g key={id} transform={`translate(${p.x},${p.y})`} className={`infra-node${lit && !lit.has(id) ? " is-dim" : ""}${on === id ? " is-pick" : ""}`} role="button" tabIndex={0} aria-pressed={on === id} onClick={() => setOn(on === id ? null : id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOn(on === id ? null : id); } }}>
                      <title>{`${n.label} · ${id.replace("as:", "AS")}${n.country ? ` · registered in ${placeName(n.country)}` : ""}`}</title>
                      <rect x={0} y={-ROW / 2 + 2} width={(ci < 2 ? X[ci + 1]! : width) - p.x - 8} height={ROW - 4} className="infra-hit" />
                      <circle cx={6} cy={0} r={3.5} fill={tone(n)} />
                      <text x={14} y={4}>{cut(labelOf(id, ci), CH[ci]!)}{n.country ? <tspan className="infra-cc"> {n.country}</tspan> : null}</text>
                    </g>
                  );
                }))}
              </svg>
            ) : <p className="text-[12.5px] text-foreground/60">The drawing needs a wider screen. Every link in it is in the tables below.</p>
          ) : feed.error ? <Unavailable error={feed.error} onRetry={feed.refetch} /> : (
            <>
              <ReadProgress name={c.name} />
              <Skeleton rows={10} />
            </>
          )}
        </div>
        {on && g && (
          <div className="mt-4 border-t border-foreground/[0.1] pt-3">
            <p className="text-[13.5px]"><a className="hover:underline" href={toNetwork(asnOf(on))}>{g.byId.get(on)?.label}</a> <span className="font-mono text-[11.5px] text-foreground/60">{on.replace("as:", "AS")} · registered in {placeName(g.byId.get(on)?.country ?? "XX")} · open its page for everything on record</span></p>
            {(g.sitesOn.get(on) ?? []).length > 0 && <p className="mt-1 text-[12.5px] text-foreground/75">Hosts {(g.sitesOn.get(on) ?? []).length} of these sites: {(g.sitesOn.get(on) ?? []).slice(0, 24).map((s) => s.host).join(", ")}{(g.sitesOn.get(on) ?? []).length > 24 ? "…" : ""}</p>}
            {g.owners(on).map((ch, i) => <p key={i} className="font-mono text-[12px] text-foreground/75">owned by {ch.map((x) => x.label).join(" › ")}</p>)}
          </div>
        )}
      </Panel>

      {g && d && (
        <div className="grid gap-[18px] lg:grid-cols-3 items-start">
          <Panel i={3} className="min-w-0" title="Who hosts them" sub="Sites per operator, and where those networks are registered.">
            <BarList items={g.ops.slice(0, 10).map((o) => ({ key: o.nets[0]!, label: o.op, value: o.sites, note: o.country ?? "" }))} format={(v) => `${v}`} onPick={(k) => setOn(on === k ? null : k)} active={on} />
            <p className="eyebrow mt-5 mb-2">registered in</p>
            <BarList items={g.regs.slice(0, 6).map(([cc, v]) => ({ key: cc, label: `${flag(cc)} ${placeName(cc)}`, value: v, note: cc === c.iso2 ? "home" : "abroad" }))} format={(v) => `${v}`} />
          </Panel>
          <Panel i={4} className="min-w-0" title="Who answers for their names" sub="The name servers of each zone: whoever runs them can point the address anywhere.">
            {nd ? <BarList items={nd.dns.slice(0, 10).map((x) => ({ key: x.key, label: x.name, value: x.zones, note: x.country ?? "" }))} format={(v) => `${v}`} /> : names.error ? <Unavailable error={names.error} onRetry={names.refetch} /> : <Skeleton rows={8} />}
          </Panel>
          <Panel i={5} className="min-w-0" title="Who takes their mail" sub="The mail servers of each zone: whoever runs them receives every message sent there.">
            {nd ? <BarList items={nd.mail.slice(0, 10).map((x) => ({ key: x.key, label: x.name, value: x.zones, note: x.country ?? "" }))} format={(v) => `${v}`} /> : names.error ? <Unavailable error={names.error} onRetry={names.refetch} /> : <Skeleton rows={8} />}
          </Panel>
        </div>
      )}

      {g && d && (
        <Panel i={6} title="Every site, and what carries it" sub={`${siteRows.length} sites: each one's host network, where it is registered, and the strongest carrier at every step to a backbone.`}>
          <SortTable rows={siteRows} columns={siteCols} rowKey={(r) => r.n.id} initial={{ key: "kind", dir: -1 }} page={20} search={(r) => `${r.n.host} ${r.n.label} ${r.net?.label ?? ""}`} exportName={`${c.name} sites and their hosting`} exportSource={d.source} />
          {d.unplaced.length > 0 && <p className="mt-3 text-[12px] text-foreground/60">No address on record for {d.unplaced.length}: {d.unplaced.slice(0, 20).join(", ")}{d.unplaced.length > 20 ? "…" : ""}.</p>}
        </Panel>
      )}
      {nd && (
        <Panel i={7} title="Every zone's names and mail" sub={`${nd.zones.length} zones behind these sites, each with the provider answering for its names and the one taking its mail.`}>
          <SortTable rows={nd.zones} columns={zoneCols} rowKey={(r) => r.zone} initial={{ key: "kind", dir: -1 }} page={20} search={(r) => `${r.zone} ${r.dns ?? ""} ${r.mail ?? ""}`} exportName={`${c.name} names and mail`} exportSource={nd.source} />
        </Panel>
      )}
      {g && d && (
        <Panel i={8} title="Who owns the links" sub="Parents and owners on record above each network and company, followed upward until the record stops.">
          {!d.ownershipRead ? <p className="text-[13px] text-foreground/60">The ownership record did not answer this time. The hosting chains are complete without it.</p> : (
            <ul className="grid gap-x-8 md:grid-cols-2">
              {d.nodes.filter((n) => n.kind !== "owner" && g.owners(n.id).length).map((n) => (
                <li key={n.id} className="py-2 border-b border-foreground/[0.1]">
                  <a className="text-[13.5px] hover:underline" href={n.kind === "network" ? toNetwork(asnOf(n.id)) : n.q ? toCompany(n.q) : "#"}>{n.label}</a> <span className="font-mono text-[11px] text-foreground/60">{n.kind === "site" ? "company" : "network"}</span>
                  {g.owners(n.id).map((ch, i) => (
                    <span key={i} className="block font-mono text-[12px] text-foreground/75">{ch.map((x, k) => <span key={x.id}>{k ? "  ›  " : ""}{x.q ? <a className="hover:underline" href={toCompany(x.q)}>{x.label}</a> : x.label}{x.what === "person" ? " (person)" : x.what === "state" ? " (state)" : ""}{x.country ? ` ${x.country}` : ""}</span>)}</span>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      <p className="mt-4 text-[12px] leading-relaxed text-foreground/60">
        How to read this, and its limits. A link is drawn only where a public record states it: {d?.source ?? "public scans, public DNS, public routing tables and Wikidata"}. "Registered in" is where a network's number is registered, not where every machine sits. Government sites are those public scans saw this month, up to four hundred; a site nobody scanned is not here. Owners are those Wikidata records.
      </p>
    </>
  );
}

/* ------------------------------------------------------------- the world */

function WorldView({ open }: { open: (iso: string) => void }) {
  const feed = useFeed<World>("infraworld");
  const w = feed.data?.data;
  useBrief(w ? {
    subject: "Who the world's governments lean on online",
    findings: [
      `${w.mapped} nations mapped so far; ${w.govAbroad} of their ${w.govSites} government sites (${pc(w.govAbroad, w.govSites)}) answer from networks registered outside the nation they serve.`,
      `Operators hosting government sites for the most nations: ${w.hosting.slice(0, 5).map((h) => `${h.op} (${h.nations} nations, ${h.gov} sites)`).join(", ")}.`,
      `Jurisdictions other nations' government sites most often sit in: ${w.jurisdictions.slice(0, 5).map((j) => `${placeName(j.country)} (${j.nations} nations)`).join(", ")}.`,
      w.dns.length ? `Name providers relied on by the most governments: ${w.dns.slice(0, 5).map((x) => `${x.op} (${x.nations})`).join(", ")}.` : "",
      w.mail.length ? `Mail providers relied on by the most governments: ${w.mail.slice(0, 5).map((x) => `${x.op} (${x.nations})`).join(", ")}.` : "",
    ].filter(Boolean),
    limits: [`This view covers the ${w.mapped} nations mapped so far, not all of them; the desk adds and refreshes a nation each time it is opened.`, "Each nation's sample is the government sites seen in public scans in the thirty days before it was mapped.", "'Registered in' is where a network's number is registered, not where its machines sit."],
  } : null);
  const cols: Column<Nation>[] = [
    { key: "c", label: "Nation", sort: (r) => placeName(r.country), render: (r) => <button type="button" className="text-left hover:underline" onClick={() => open(r.country)}>{flag(r.country)} {placeName(r.country)}</button> },
    { key: "gov", label: "Gov sites", right: true, sort: (r) => r.gov, render: (r) => <span className="font-mono">{int(r.gov)}</span> },
    { key: "share", label: "Hosted abroad", right: true, sort: (r) => r.share ?? -1, value: (r) => (r.share == null ? null : Math.round(r.share * 1000) / 10), render: (r) => <span className="font-mono">{r.share == null ? "–" : `${Math.round(r.share * 100)}%`}</span> },
    { key: "host", label: "Main host", sort: (r) => r.host ?? "~", render: (r) => <span>{r.host ?? "–"}</span> },
    { key: "dns", label: "Main names", sort: (r) => r.dns ?? "~", render: (r) => <span>{r.dns ?? "–"}</span> },
    { key: "mail", label: "Main mail", sort: (r) => r.mail ?? "~", render: (r) => <span>{r.mail ?? "–"}</span> },
    { key: "at", label: "Mapped", sort: (r) => r.at, value: (r) => r.at, render: (r) => <span className="font-mono text-[11.5px] text-foreground/60">{ago(r.at)}</span> },
  ];
  const leanItems = (xs: Lean[]) => xs.slice(0, 10).map((x) => ({ key: x.op, label: x.op, value: x.nations, note: `${x.gov} sites${x.registered ? ` · ${x.registered}` : ""}` }));
  return (
    <>
      <section className="srf-kpis" aria-label="summary">
        <Kpi i={1} label="Nations mapped" value={w ? `${w.mapped}` : "–"} foot={`of ${COUNTRIES.length}; one more each time the desk is opened`} />
        <Kpi i={2} label="Government sites" value={w ? int(w.govSites) : "–"} foot="placed on a network" />
        <Kpi i={3} label="Hosted abroad" value={w ? pc(w.govAbroad, w.govSites) : "–"} foot="on networks registered outside the nation served" />
        <Kpi i={4} label="Names and mail read" value={w ? `${w.withDns}` : "–"} foot="nations" />
      </section>
      {w ? (
        <>
          <div className="grid gap-[18px] lg:grid-cols-2 items-start">
            <Panel i={2} className="min-w-0" title="The companies they lean on" sub="Operators hosting government sites, by how many nations rely on them." actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} label="read" />}>
              <BarList items={leanItems(w.hosting)} format={(v) => `${v} nations`} />
            </Panel>
            <Panel i={3} className="min-w-0" title="The countries they lean on" sub="Where the networks hosting other nations' government sites are registered.">
              <BarList items={w.jurisdictions.slice(0, 10).map((j) => ({ key: j.country, label: `${flag(j.country)} ${placeName(j.country)}`, value: j.nations, note: `${j.gov} sites` }))} format={(v) => `${v} nations`} />
            </Panel>
            <Panel i={4} className="min-w-0" title="Who answers for their names" sub="Name providers, by how many governments rely on them.">
              {w.dns.length ? <BarList items={leanItems(w.dns)} format={(v) => `${v} nations`} /> : <p className="text-[13px] text-foreground/60">No nation's names have been read yet.</p>}
            </Panel>
            <Panel i={5} className="min-w-0" title="Who takes their mail" sub="Mail providers, by how many governments rely on them.">
              {w.mail.length ? <BarList items={leanItems(w.mail)} format={(v) => `${v} nations`} /> : <p className="text-[13px] text-foreground/60">No nation's mail has been read yet.</p>}
            </Panel>
          </div>
          <Panel i={6} title="Every nation mapped" sub="Choose one to open its full map.">
            <SortTable rows={w.nations} columns={cols} rowKey={(r) => r.country} initial={{ key: "share", dir: -1 }} page={25} search={(r) => `${placeName(r.country)} ${r.host ?? ""} ${r.dns ?? ""} ${r.mail ?? ""}`} exportName="government dependence by nation" exportSource={w.source} />
          </Panel>
          <p className="mt-4 text-[12px] leading-relaxed text-foreground/60">Coverage: {w.mapped} nations with government sites in public scans{w.empty ? `, and ${w.empty} with none on record` : ""}. Oldest map {w.oldest ? ago(w.oldest) : "–"}, newest {w.newest ? ago(w.newest) : "–"}. Sources: {w.source}.</p>
        </>
      ) : feed.error ? <Unavailable error={feed.error} onRetry={feed.refetch} /> : <Skeleton rows={12} className="srf-card srf-pad" />}
    </>
  );
}
