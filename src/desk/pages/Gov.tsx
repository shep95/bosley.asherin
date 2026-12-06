import { possessive } from "../rank";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { toInfra, toNetwork } from "../links";
import { useBrief } from "../report";
import { useFeed } from "../api";
import { COUNTRIES } from "../catalog";
import { ago, flag, int } from "../format";
import { govSuffix } from "../gov";
import { Kpi, LiveBadge, Panel, Skeleton, Unavailable } from "../kit";
import { useSearchParams } from "../nav";
import { readHere } from "../Reader";

interface Host { host: string; title: string; last: string; pages: number; server: string | null; hostedIn: string | null; newCert: boolean; ip?: string | null; asn?: string | null; network?: string | null; issuer?: string | null }
interface Seen { url: string; host: string; title: string; seen: string }

/** What a page seen by the scans looks like it is, from its title and its host: read from the record, not guessed. */
function kindOf(p: Seen, fresh: Set<string>): { label: string; tone: "bad" | "new" | "plain" } {
  const t = (p.title || "").toLowerCase();
  if (/\b(40[0-9]|50[0-9])\b|error|unavailable|not found|forbidden|access denied|attention required|timed out|maintenance/.test(t)) return { label: "down or blocked", tone: "bad" };
  if (fresh.has(p.host)) return { label: "new site", tone: "new" };
  if (/log ?in|sign ?in|account|password|portal/.test(t)) return { label: "sign-in", tone: "plain" };
  return { label: "page", tone: "plain" };
}
interface SitesData { suffix: string; assumed: boolean; main: string[]; hosts: Host[]; pages: Seen[]; total: number; source: string }
interface Infra {
  addresses: { v4: string[]; v6: string[] };
  alias: string | null;
  network: { asn: string | null; name: string | null; range: string | null; country: string | null; registry: string | null } | null;
  reverse: string | null;
  nameservers: { zone: string; hosts: string[] } | null;
  mail: { zone: string; hosts: string[] } | null;
  spf: { zone: string; record: string } | null;
  dmarc: { zone: string; record: string; policy: string | null } | null;
  door: { status: number; url: string; redirects: string[]; server: string | null; software: string | null; cdn: string | null; protections: Record<string, string | null> } | { error: string };
  certificate: { issuer: string; from: string | null; validDays: number | null; seen: string | null } | null;
  lastScan: { time: string | null; ip: string | null; requests: number | null; bytes: number | null; thirdPartyAddresses: number | null } | null;
  source: string;
}
interface PagesData { host: string; from: string | null; dated: boolean; pages: { url: string; changed: string | null }[]; note: string | null; infra?: Infra | null }

const PROTECTIONS: [string, string][] = [
  ["strict-transport-security", "forces encrypted connections"],
  ["content-security-policy", "limits what the page may load"],
  ["x-frame-options", "stops other sites framing it"],
  ["x-content-type-options", "stops file-type guessing"],
  ["referrer-policy", "limits what it tells other sites"],
  ["permissions-policy", "limits camera, location and the like"],
];
const DMARC: Record<string, string> = { reject: "forged mail is rejected", quarantine: "forged mail goes to spam", none: "forged mail is only reported, not stopped" };
const expired = (c: { from: string | null; validDays: number | null }) => {
  if (!c.from || !c.validDays) return null;
  const end = Date.parse(c.from) + c.validDays * 86_400_000;
  return Number.isFinite(end) && end < Date.now() ? new Date(end).toISOString().slice(0, 10) : null;
};
const kb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} kB`);

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="infra-row">
      <dt>{k}</dt>
      <dd>{children}</dd>
    </div>
  );
}
const none = <span className="text-foreground/60">none on record</span>;

function Infrastructure({ x }: { x: Infra }) {
  const door = "error" in x.door ? null : x.door;
  return (
    <section className="mb-6" aria-label="infrastructure">
      <p className="eyebrow mb-2">infrastructure</p>
      <dl className="infra">
        <Row k="Addresses">{x.addresses.v4.length || x.addresses.v6.length ? [...x.addresses.v4, ...x.addresses.v6].join("  ") : none}{x.addresses.v4.length > 0 && x.addresses.v6.length === 0 && <span className="text-foreground/60">  (no IPv6)</span>}</Row>
        {x.alias && <Row k="Points to">{x.alias}</Row>}
        <Row k="Network">{x.network ? <>{x.network.asn ? <a className="hover:underline" href={toNetwork(x.network.asn)}>{x.network.name ?? "unnamed"}</a> : x.network.name ?? "unnamed"} <span className="text-foreground/60">{[x.network.asn, x.network.range, x.network.country && `registered in ${x.network.country}`, x.network.registry].filter(Boolean).join(" · ")}</span></> : none}</Row>
        {x.reverse && <Row k="Reverse name">{x.reverse}</Row>}
        <Row k="Front door">{door ? <>{door.status} <span className="text-foreground/60">{[door.cdn && `behind ${door.cdn}`, door.server && `server ${door.server}`, door.software && `built on ${door.software}`, door.redirects.length ? `after ${door.redirects.length} redirect${door.redirects.length > 1 ? "s" : ""} to ${door.url}` : null].filter(Boolean).join(" · ")}</span></> : <span className="text-foreground/60">did not answer an ordinary request ({"error" in x.door ? x.door.error : ""})</span>}</Row>
        <Row k="Certificate">{x.certificate ? <>{x.certificate.issuer} <span className="text-foreground/60">{[x.certificate.from && `issued ${x.certificate.from.slice(0, 10)}`, x.certificate.validDays && `valid ${x.certificate.validDays} days`, x.certificate.seen && `seen ${ago(x.certificate.seen)}`].filter(Boolean).join(" · ")}</span>{expired(x.certificate) && <span className="text-[#D14D41]"> · that certificate ran out on {expired(x.certificate)}; unless it was renewed since, browsers will warn visitors away</span>}</> : none}</Row>
        <Row k="Name servers">{x.nameservers ? <>{x.nameservers.hosts.join("  ")} <span className="text-foreground/60">for {x.nameservers.zone}</span></> : <span className="text-foreground/60">the resolvers gave no answer</span>}</Row>
        <Row k="Mail servers">{x.mail?.hosts.length ? <>{x.mail.hosts.join("  ")} <span className="text-foreground/60">for {x.mail.zone}</span></> : none}</Row>
        <Row k="Mail sender list">{x.spf ? <span className="break-all">{x.spf.record}</span> : none}</Row>
        <Row k="Forged-mail rule">{x.dmarc ? <>{x.dmarc.policy ?? "set"} <span className="text-foreground/60">{x.dmarc.policy ? DMARC[x.dmarc.policy] ?? "" : ""} · on {x.dmarc.zone}</span></> : <span className="text-foreground/60">none: nothing tells mail services to refuse forged mail from this name</span>}</Row>
        {door && (
          <Row k="Protections">
            {door.status >= 400 && <p className="text-foreground/60 mb-1">The site answered {door.status}{door.cdn ? `, most likely ${door.cdn}'s check for automated visitors` : ""}, so these are that page's settings and may differ from what a person's browser gets.</p>}
            <ul className="infra-list">
              {PROTECTIONS.map(([key, what]) => (
                <li key={key}>
                  <span className={door.protections[key] ? "text-[#879A39]" : "text-[#D14D41]"}>{door.protections[key] ? "set" : "missing"}</span> {key} <span className="text-foreground/60">{what}</span>
                </li>
              ))}
            </ul>
          </Row>
        )}
        {x.lastScan?.requests != null && <Row k="Page weight">{x.lastScan.requests} requests{x.lastScan.bytes ? `, ${kb(x.lastScan.bytes)}` : ""}{x.lastScan.thirdPartyAddresses ? <span className="text-foreground/60"> · loaded from {x.lastScan.thirdPartyAddresses} addresses</span> : null}</Row>}
      </dl>
      <p className="mt-2 text-[11.5px] leading-relaxed text-foreground/60">Public records only: {x.source}.</p>
    </section>
  );
}

const pathOf = (u: string) => { try { const x = new URL(u); return decodeURI(x.pathname + x.search) || "/"; } catch { return u; } };

/**
 * Every nation's government sites: the domain ending they live under, the
 * sites and pages public scans have seen this month, and for any one site
 * the pages its own sitemap says changed last.
 */
export default function Gov() {
  const [params, setParams] = useSearchParams();
  const country = (params.get("country") ?? "US").toUpperCase();
  const host = params.get("host") ?? "";
  const [find, setFind] = useState("");
  const go = (next: Record<string, string>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) v ? p.set(k, v) : p.delete(k);
    setParams(p);
  };
  const c = COUNTRIES.find((x) => x.iso2 === country) ?? COUNTRIES.find((x) => x.iso2 === "US")!;
  const { suffix, assumed } = govSuffix(c.iso2);
  const sites = useFeed<SitesData>("gov", { country: c.iso2 });
  const pages = useFeed<PagesData>("gov", { host }, !!host);
  const d = sites.data?.data;
  const hosts = useMemo(() => {
    const n = find.trim().toLowerCase();
    return (d?.hosts ?? []).filter((h) => !n || `${h.host} ${h.title}`.toLowerCase().includes(n));
  }, [d, find]);
  const newest = d?.hosts[0]?.last;
  const pd = pages.data?.data;
  const inf = pd?.infra;
  const abroad = d ? d.hosts.filter((h) => h.hostedIn && h.hostedIn !== c.iso2).length : 0;
  useBrief(d ? {
    subject: host ? `${host}, a ${c.name} government site` : `${possessive(c.name)} government sites under .${suffix}`,
    findings: [
      `${d.hosts.length} distinct sites under .${suffix} seen in ${d.total} public scans this month; the latest ${newest ? ago(newest) : "unknown"}.`,
      `${abroad} of them were seen answering from outside ${c.name}.`,
      ...(host && pd ? [`${pd.pages.length} pages listed by ${host}${pd.from ? ` (from ${pd.from})` : ""}.`] : []),
      ...(inf?.network ? [`${host} answers from ${inf.network.name ?? "an unnamed network"} (${inf.network.asn ?? "?"}), registered in ${inf.network.country ?? "?"}.`] : []),
    ],
    limits: ["A site no one scanned this month is not listed.", "'Seen answering from' is where the scanner reached it, which for sites behind a delivery network is the nearest edge, not the origin."],
  } : null);

  return (
    <>
      <section className="srf-kpis" aria-label="coverage">
        <Kpi i={1} label="Government ending" value={<span className="font-mono">.{suffix}</span>} foot={assumed ? "assumed from the country code" : `${possessive(c.name)} government domain`} />
        <Kpi i={2} label="Sites seen" value={d ? int(d.hosts.length) : "–"} foot="distinct sites in the latest scans" />
        <Kpi i={3} label="Scans this month" value={d ? int(d.total) : "–"} foot="public scans under this ending" />
        <Kpi i={4} label="Last seen" value={newest ? ago(newest) : "–"} foot="most recent scan" />
      </section>

      <div className="grid gap-[18px] lg:grid-cols-[1fr_1.15fr] items-start">
        <Panel i={2} className="min-w-0" title="Sites" sub={`The main domain and every subdomain under .${suffix} seen in public scans. Choose one for what it runs on and its changed pages.`} actions={<LiveBadge at={sites.data?.at} fetching={sites.isFetching} label="read" />}>
          <div className="flex flex-wrap gap-3 mb-4">
            <label className="srf-search">
              <span className="srf-sr">Country</span>
              <select value={c.iso2} onChange={(e) => { setFind(""); go({ country: e.target.value, host: "" }); }}>
                {COUNTRIES.map((x) => (
                  <option key={x.iso2} value={x.iso2} className="bg-[#100F0F]">{flag(x.iso2)} {x.name}</option>
                ))}
              </select>
            </label>
            <a className="srf-chip !h-8 !text-[12px]" href={toInfra(c.iso2)}>what they stand on</a>
            <label className="srf-search flex-1">
              <Search />
              <span className="srf-sr">Find a site</span>
              <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a site" />
            </label>
          </div>
          {d ? (
            hosts.length ? (
              <ul className="max-h-[70vh] overflow-y-auto pr-1">
                {hosts.map((h) => (
                  <li key={h.host} className="cv-row-sm border-b border-foreground/[0.1] last:border-0">
                    <button type="button" aria-pressed={host === h.host} onClick={() => go({ host: host === h.host ? "" : h.host })} className="gov-host w-full text-left py-2.5 px-2 rounded-md">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="font-mono text-[13px] break-all">{h.host}</span>
                        <span className="font-mono text-[11px] text-foreground/60 whitespace-nowrap">{ago(h.last)}</span>
                      </span>
                      <span className="block text-[12.5px] text-foreground/70 truncate">{h.title || "no page title"}</span>
                      <span className="block font-mono text-[11px] text-foreground/60">
                        {h.host === suffix || h.host === `www.${suffix}` ? "main domain" : "subdomain"}
                        {h.pages > 1 ? ` · ${h.pages} pages seen` : ""}
                        {h.hostedIn ? ` · hosted in ${h.hostedIn}` : ""}
                        {h.server ? ` · ${h.server}` : ""}
                        {h.newCert ? " · new certificate this week" : ""}
                      </span>
                      {(h.ip || h.network) && <span className="block font-mono text-[11px] text-foreground/60 break-all">{[h.ip, h.network && `${h.network}${h.asn ? ` (${h.asn})` : ""}`, h.issuer && `cert by ${h.issuer}`].filter(Boolean).join(" · ")}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-foreground/60">{d.hosts.length ? "Nothing matches." : `No public scan has seen a site under .${suffix} in the last thirty days${assumed ? "; this country may keep its government sites under a different ending" : ""}.`}</p>
            )
          ) : sites.error ? (
            <Unavailable error={sites.error} onRetry={sites.refetch} />
          ) : (
            <Skeleton rows={10} />
          )}
        </Panel>

        {host ? (
          <Panel i={3} className="min-w-0" title={<span className="font-mono break-all">{host}</span>} sub={pages.data?.data.dated ? `What it runs on, and the pages its own sitemap (${pages.data.data.from}) says changed most recently.` : "What it runs on, and the pages in its own sitemap."} actions={<button type="button" className="srf-chip !h-7 !text-[12px]" onClick={() => go({ host: "" })}>All sites</button>}>
            {pages.data ? (
              <>
                {pages.data.data.infra && <Infrastructure x={pages.data.data.infra} />}
                <p className="eyebrow mb-2">changed pages</p>
                {pages.data.data.note && <p className="mb-3 text-[13px] text-foreground/70">{pages.data.data.note}</p>}
                <ul>
                  {pages.data.data.pages.map((p) => (
                    <li key={p.url} className="cv-row-sm flex items-baseline justify-between gap-3 py-2 border-b border-foreground/[0.1] last:border-0">
                      <a href={p.url} target="_blank" rel="noopener noreferrer" onClick={readHere({ url: p.url, title: pathOf(p.url), source: host })} className="font-mono text-[12.5px] break-all hover:underline">{pathOf(p.url)}</a>
                      <span className="font-mono text-[11px] text-foreground/60 whitespace-nowrap">{p.changed ? ago(p.changed) : ""}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : pages.error ? (
              <Unavailable error={pages.error} onRetry={pages.refetch} />
            ) : (
              <Skeleton rows={10} />
            )}
          </Panel>
        ) : (
          <Panel i={3} className="min-w-0" title="Pages seen lately" sub={`The newest pages public scans have loaded under .${suffix}, newest first.`}>
            {d ? (
              d.pages.length ? (
                <ul>
                  {d.pages.map((p) => {
                    const k = kindOf(p, new Set(d.hosts.filter((h) => h.newCert).map((h) => h.host)));
                    return (
                    <li key={p.url} className="cv-row-sm py-2 border-b border-foreground/[0.1] last:border-0">
                      <span className={`gov-kind is-${k.tone}`}>{k.label}</span>
                      <a href={p.url} target="_blank" rel="noopener noreferrer" onClick={readHere({ url: p.url, title: p.title || pathOf(p.url), source: p.host })} className="block text-[13.5px] hover:underline">{p.title || pathOf(p.url)}</a>
                      <span className="flex justify-between gap-3 font-mono text-[11px] text-foreground/60">
                        <span className="truncate">{p.host}{pathOf(p.url)}</span>
                        <span className="whitespace-nowrap">{ago(p.seen)}</span>
                      </span>
                    </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[13px] text-foreground/60">Nothing seen this month.</p>
              )
            ) : sites.error ? (
              <Unavailable error={sites.error} onRetry={sites.refetch} />
            ) : (
              <Skeleton rows={10} />
            )}
          </Panel>
        )}
      </div>
      <p className="mt-4 text-[12px] leading-relaxed text-foreground/60">
        What this is and is not: {d?.source ?? "urlscan.io public scans, last 30 days"}. No public record lists every government site of every nation without a key, so a site no one has scanned will not appear. A site's infrastructure is read from public DNS, the routing table and one ordinary request to its front page; nothing is probed. Its changed pages come from its own sitemap; sites without one, or without dates in it, are marked so.
      </p>
    </>
  );
}
