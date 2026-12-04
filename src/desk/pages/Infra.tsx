import { useMemo, useState } from "react";
import { useFeed } from "../api";
import { COUNTRIES, placeName } from "../catalog";
import { flag, int } from "../format";
import { BarList, Kpi, LiveBadge, Panel, Skeleton, Unavailable, useWidth } from "../kit";
import { useSearchParams } from "../nav";

interface Node { id: string; kind: "site" | "network" | "owner"; label: string; country: string | null; group?: "gov" | "company"; backbone?: boolean; registry?: string | null; what?: "person" | "state" | "organisation" }
interface Edge { from: string; to: string; kind: "hosted on" | "carried by" | "owned by"; weight?: number }
interface InfraData { country: string; nodes: Node[]; edges: Edge[]; counts: { sites: number; gov: number; companies: number; placed: number; abroad: number; networks: number; backbones: number }; unplaced: string[]; ownershipRead: boolean; source: string }

const HOME = "#879A39", ABROAD = "#DA702C", SPINE = "#8B7EC8", PAPER = "#CECDC3", MUTE = "#878580";
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const host = (id: string) => id.replace(/^site:/, "");

/**
 * What a nation's government and best-known companies stand on: each site,
 * the network that hosts it, the networks that carry that network, down to
 * the backbones; and who owns each link in the chain.
 */
export default function Infra() {
  const [params, setParams] = useSearchParams();
  const iso = (params.get("country") ?? "US").toUpperCase();
  const c = COUNTRIES.find((x) => x.iso2 === iso) ?? COUNTRIES.find((x) => x.iso2 === "US")!;
  const feed = useFeed<InfraData>("infra", { country: c.iso2 });
  const d = feed.data?.data;
  const [pick, setPick] = useState<string | null>(null);
  const [box, width] = useWidth<HTMLDivElement>();

  const g = useMemo(() => {
    if (!d) return null;
    const byId = new Map(d.nodes.map((n) => [n.id, n]));
    const out = new Map<string, Edge[]>();
    const inn = new Map<string, Edge[]>();
    for (const e of d.edges) {
      out.set(e.from, [...(out.get(e.from) ?? []), e]);
      inn.set(e.to, [...(inn.get(e.to) ?? []), e]);
    }
    for (const list of out.values()) list.sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0));
    const hostNets = new Set(d.edges.filter((e) => e.kind === "hosted on").map((e) => e.to));
    const sites = d.nodes.filter((n) => n.kind === "site").sort((a, b) => (a.group === b.group ? 0 : a.group === "gov" ? -1 : 1));
    const nets = d.nodes.filter((n) => n.kind === "network");
    const count = (id: string) => (inn.get(id) ?? []).filter((e) => e.kind === "hosted on").length;
    const cols = [
      sites,
      nets.filter((n) => hostNets.has(n.id)).sort((a, b) => count(b.id) - count(a.id)),
      nets.filter((n) => !hostNets.has(n.id) && !n.backbone),
      nets.filter((n) => !hostNets.has(n.id) && n.backbone),
    ];
    // one site's route: the strongest carrier at each step, until a backbone or the record ends
    const route = (id: string) => {
      const path: Node[] = [];
      const seen = new Set<string>();
      let at = (out.get(id) ?? []).find((e) => e.kind === "hosted on")?.to;
      while (at && !seen.has(at) && path.length < 6) {
        seen.add(at);
        const n = byId.get(at);
        if (!n) break;
        path.push(n);
        if (n.backbone) break;
        at = (out.get(at) ?? []).find((e) => e.kind === "carried by")?.to;
      }
      return path;
    };
    // every chain of owners above a thing, four links deep at most
    const owners = (id: string) => {
      const chains: Node[][] = [];
      const walk = (at: string, path: Node[], seen: Set<string>) => {
        const next = (out.get(at) ?? []).filter((e) => e.kind === "owned by" && !seen.has(e.to));
        if (!next.length || path.length >= 4) { if (path.length) chains.push(path); return; }
        for (const e of next.slice(0, 3)) { const n = byId.get(e.to); if (n) walk(e.to, [...path, n], new Set([...seen, e.to])); }
      };
      walk(id, [], new Set([id]));
      return chains.slice(0, 4);
    };
    // everything up and down the hosting chain from one point
    const lit = (id: string) => {
      const on = new Set([id]);
      const go = (from: string, map: Map<string, Edge[]>, end: "to" | "from") => { for (const e of map.get(from) ?? []) if (e.kind !== "owned by" && !on.has(e[end])) { on.add(e[end]); go(e[end], map, end); } };
      go(id, out, "to");
      go(id, inn, "from");
      return on;
    };
    const tally = (key: (n: Node) => string | null) => {
      const m = new Map<string, number>();
      for (const s of sites) { const n = route(s.id)[0]; const k = n ? key(n) : null; if (k) m.set(k, (m.get(k) ?? 0) + 1); }
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    return { byId, cols, route, owners, lit, sites, byNetwork: tally((n) => n.id), byCountry: tally((n) => n.country), owned: d.nodes.filter((n) => n.kind !== "owner" && (out.get(n.id) ?? []).some((e) => e.kind === "owned by")) };
  }, [d]);

  const on = useMemo(() => (g && pick ? g.lit(pick) : null), [g, pick]);
  const tone = (n: Node) => (n.kind === "site" ? (n.group === "gov" ? PAPER : MUTE) : n.backbone ? SPINE : n.country === c.iso2 ? HOME : ABROAD);
  const where = (n: Node) => (n.country ? `${flag(n.country)} ${n.country}` : "");

  // the drawing: four columns, a line for every recorded link between neighbouring columns
  const ROW = 27;
  const X = [0, 0.37, 0.64, 0.84].map((f) => Math.round(f * width));
  const CH = [Math.max(14, Math.floor((X[1]! - 24) / 7.2)), Math.max(12, Math.floor((X[2]! - X[1]! - 24) / 7.2)), Math.max(10, Math.floor((X[3]! - X[2]! - 24) / 7.2)), Math.max(10, Math.floor((width - X[3]! - 16) / 7.2))];
  const tall = g ? Math.max(...g.cols.map((col) => col.length)) * ROW + 30 : 0;
  const pos = new Map<string, { x: number; y: number; col: number }>();
  if (g) g.cols.forEach((col, ci) => col.forEach((n, i) => pos.set(n.id, { x: X[ci]!, y: 30 + ((i + 0.5) * (tall - 30)) / col.length, col: ci })));

  return (
    <>
      <section className="srf-kpis" aria-label="summary">
        <Kpi i={1} label="Sites mapped" value={d ? int(d.counts.sites) : "–"} foot={d ? `${d.counts.gov} government, ${d.counts.companies} companies` : "government and best-known companies"} />
        <Kpi i={2} label="Hosted abroad" value={d ? `${d.counts.abroad} of ${d.counts.placed}` : "–"} foot={`on networks registered outside ${c.name}`} />
        <Kpi i={3} label="Host networks" value={d ? int(d.counts.networks) : "–"} foot="distinct networks these sites sit on" />
        <Kpi i={4} label="Backbones reached" value={d ? int(d.counts.backbones) : "–"} foot="networks that pay no one for transit" />
      </section>

      <Panel
        i={2}
        title="What it all stands on"
        sub={`${c.name}'s government sites and best-known companies, each followed to the network that hosts it, the networks that carry that network, and the backbones at the end. Choose anything to trace its chain.`}
        actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} label="read" />}
      >
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <label className="srf-search">
            <span className="srf-sr">Country</span>
            <select value={c.iso2} onChange={(e) => { setPick(null); const p = new URLSearchParams(params); p.set("country", e.target.value); setParams(p); }}>
              {COUNTRIES.map((x) => (
                <option key={x.iso2} value={x.iso2} className="bg-[#100F0F]">{flag(x.iso2)} {x.name}</option>
              ))}
            </select>
          </label>
          <ul className="infra-key">
            <li><i className="k-gov" />government site</li>
            <li><i className="k-co" />company site</li>
            <li><i className="k-home" />network registered in {c.name}</li>
            <li><i className="k-abroad" />network registered abroad</li>
            <li><i className="k-spine" />backbone</li>
          </ul>
          {pick && <button type="button" className="srf-chip !h-7 !text-[12px]" onClick={() => setPick(null)}>Show everything</button>}
        </div>
        <div ref={box}>
          {g && d ? (
            width >= 720 ? (
              <svg width={width} height={tall} role="img" aria-label={`dependency map for ${c.name}`} className="infra-map">
                {["sites", "hosted on", "carried by", "backbones"].map((t, i) => (g.cols[i]!.length ? <text key={t} x={X[i]! + 14} y={12} className="infra-head">{t}</text> : null))}
                {d.edges.filter((e) => e.kind !== "owned by").map((e) => {
                  const a = pos.get(e.from), b = pos.get(e.to);
                  if (!a || !b || a.col >= b.col) return null;
                  const x1 = a.x + 14 + Math.min(g.byId.get(e.from)!.label.length, CH[a.col]!) * 7.2 + 6, x2 = b.x + 4, mid = (x1 + x2) / 2;
                  const hot = on ? on.has(e.from) && on.has(e.to) : false;
                  return <path key={`${e.from}>${e.to}`} d={`M${x1},${a.y}C${mid},${a.y} ${mid},${b.y} ${x2},${b.y}`} className={`infra-line${hot ? " is-hot" : on ? " is-dim" : ""}`} />;
                })}
                {g.cols.flat().map((n) => {
                  const p = pos.get(n.id)!;
                  return (
                    <g key={n.id} transform={`translate(${p.x},${p.y})`} className={`infra-node${on && !on.has(n.id) ? " is-dim" : ""}${pick === n.id ? " is-pick" : ""}`} role="button" tabIndex={0} aria-pressed={pick === n.id} onClick={() => setPick(pick === n.id ? null : n.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPick(pick === n.id ? null : n.id); } }}>
                      <title>{`${n.label}${n.kind === "site" ? ` (${host(n.id)})` : ` · ${n.id.replace("as:", "AS")}${n.country ? ` · registered in ${placeName(n.country)}` : ""}`}`}</title>
                      <rect x={0} y={-ROW / 2 + 2} width={(p.col < 3 ? X[p.col + 1]! : width) - p.x - 8} height={ROW - 4} className="infra-hit" />
                      <circle cx={6} cy={0} r={3.5} fill={tone(n)} />
                      <text x={14} y={4}>{cut(n.label, CH[p.col]!)}{n.kind === "network" && n.country ? <tspan className="infra-cc"> {n.country}</tspan> : null}</text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <p className="text-[12.5px] text-foreground/60">The drawing needs a wider screen. Every chain in it is written out below.</p>
            )
          ) : feed.error ? (
            <Unavailable error={feed.error} onRetry={feed.refetch} />
          ) : (
            <>
              <p className="mb-3 text-[12.5px] text-foreground/60">Reading DNS, routing tables and ownership records for {c.name}. The first read of a country takes up to twenty seconds.</p>
              <Skeleton rows={10} />
            </>
          )}
        </div>
      </Panel>

      {g && d && (
        <div className="grid gap-[18px] lg:grid-cols-[1.25fr_1fr] items-start">
          <Panel i={3} className="min-w-0" title="Every chain, written out" sub="Each site, the network hosting it, then the strongest carrier at every step until a backbone or the end of the record.">
            {(["gov", "company"] as const).map((grp) => {
              const list = g.sites.filter((s) => s.group === grp);
              if (!list.length) return null;
              return (
                <section key={grp} className="mb-5 last:mb-0">
                  <p className="eyebrow mb-1">{grp === "gov" ? "government" : "companies"}</p>
                  <ul>
                    {list.map((s) => {
                      const path = g.route(s.id);
                      const own = g.owners(s.id);
                      return (
                        <li key={s.id} className="cv-row-sm py-2.5 border-b border-foreground/[0.1] last:border-0">
                          <span className="block text-[13.5px]">{s.label} {s.label !== host(s.id) && <span className="font-mono text-[11.5px] text-foreground/60">{host(s.id)}</span>}</span>
                          <span className="block font-mono text-[12px] leading-relaxed">
                            {path.length ? path.map((n, i) => (
                              <span key={n.id}><span className="text-foreground/50"> {i ? "carried by" : "hosted on"} </span><span style={{ color: tone(n) }}>{n.label}</span><span className="text-foreground/60"> {where(n)}</span></span>
                            )) : <span className="text-foreground/60">its address could not be placed on a network</span>}
                            {path.length > 0 && !path[path.length - 1]!.backbone && <span className="text-foreground/50"> · the public record ends here</span>}
                          </span>
                          {own.map((chain, i) => (
                            <span key={i} className="block font-mono text-[12px] text-foreground/75">
                              <span className="text-foreground/50">owned by </span>{chain.map((n) => `${n.label}${n.country ? ` (${n.country})` : ""}`).join("  ›  ")}
                            </span>
                          ))}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
            {d.unplaced.length > 0 && <p className="mt-3 text-[12px] text-foreground/60">No address on record for: {d.unplaced.join(", ")}.</p>}
          </Panel>

          <div className="grid gap-[18px] min-w-0">
            <Panel i={4} title="Who it leans on" sub="How many of these sites sit on each network, and in whose jurisdiction those networks are registered.">
              <p className="eyebrow mb-2">networks</p>
              <BarList items={g.byNetwork.slice(0, 8).map(([id, v]) => ({ key: id, label: g.byId.get(id)?.label ?? id, value: v, note: g.byId.get(id)?.country ?? "" }))} format={(v) => `${v} site${v === 1 ? "" : "s"}`} onPick={(k) => setPick(pick === k ? null : k)} active={pick} />
              <p className="eyebrow mt-5 mb-2">countries</p>
              <BarList items={g.byCountry.slice(0, 8).map(([cc, v]) => ({ key: cc, label: `${flag(cc)} ${placeName(cc)}`, value: v, note: cc === c.iso2 ? "at home" : "abroad" }))} format={(v) => `${v} site${v === 1 ? "" : "s"}`} />
            </Panel>
            <Panel i={5} title="Who owns the links" sub="The parent and the owners on record above each network and company, followed upward until the record stops.">
              {!d.ownershipRead ? (
                <p className="text-[13px] text-foreground/60">The ownership record did not answer this time. The hosting chains above are complete without it.</p>
              ) : g.owned.length ? (
                <ul>
                  {g.owned.map((n) => (
                    <li key={n.id} className="py-2 border-b border-foreground/[0.1] last:border-0">
                      <span className="block text-[13.5px]">{n.label} <span className="font-mono text-[11px] text-foreground/60">{n.kind === "site" ? "company" : "network"}</span></span>
                      {g.owners(n.id).map((chain, i) => (
                        <span key={i} className="block font-mono text-[12px] text-foreground/75">{chain.map((x) => `${x.label}${x.what === "person" ? " (person)" : x.what === "state" ? " (state)" : ""}${x.country ? ` ${x.country}` : ""}`).join("  ›  ")}</span>
                      ))}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-foreground/60">No owner is on record for anything on this map.</p>
              )}
            </Panel>
          </div>
        </div>
      )}

      <p className="mt-4 text-[12px] leading-relaxed text-foreground/60">
        How to read this, and its limits. A link is drawn only where a public record states it: {d?.source ?? "public DNS, public routing tables and Wikidata"}. "Carried by" shows the two networks most often seen directly upstream; large networks also swap traffic with many others as equals, which is not drawn. "Registered in" is where the network's number is registered, not where every machine sits: a network registered abroad can serve from inside the country. "Owned by" lists parents and shareholders on record, which for listed companies means their largest known holders, not all of them. Government sites are the ten most recently seen in public scans; companies are the ten the most Wikipedia editions cover, so this is a sample, not a census.
      </p>
    </>
  );
}
