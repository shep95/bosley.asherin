import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useFeed } from "../api";
import { COUNTRIES } from "../catalog";
import { ago, flag, int } from "../format";
import { govSuffix } from "../gov";
import { Kpi, LiveBadge, Panel, Skeleton, Unavailable } from "../kit";
import { useSearchParams } from "../nav";
import { readHere } from "../Reader";

interface Host { host: string; title: string; last: string; pages: number; server: string | null; hostedIn: string | null; newCert: boolean }
interface Seen { url: string; host: string; title: string; seen: string }
interface SitesData { suffix: string; assumed: boolean; main: string[]; hosts: Host[]; pages: Seen[]; total: number; source: string }
interface PagesData { host: string; from: string | null; dated: boolean; pages: { url: string; changed: string | null }[]; note: string | null }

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

  return (
    <>
      <section className="srf-kpis" aria-label="coverage">
        <Kpi i={1} label="Government ending" value={<span className="font-mono">.{suffix}</span>} foot={assumed ? "assumed from the country code" : `${c.name}'s government domain`} />
        <Kpi i={2} label="Sites seen" value={d ? int(d.hosts.length) : "–"} foot="distinct sites in the latest scans" />
        <Kpi i={3} label="Scans this month" value={d ? int(d.total) : "–"} foot="public scans under this ending" />
        <Kpi i={4} label="Last seen" value={newest ? ago(newest) : "–"} foot="most recent scan" />
      </section>

      <div className="grid gap-[18px] lg:grid-cols-[1fr_1.15fr] items-start">
        <Panel i={2} className="min-w-0" title="Sites" sub={`The main domain and every subdomain under .${suffix} seen in public scans. Choose one to list its changed pages.`} actions={<LiveBadge at={sites.data?.at} fetching={sites.isFetching} label="read" />}>
          <div className="flex flex-wrap gap-3 mb-4">
            <label className="srf-search">
              <span className="srf-sr">Country</span>
              <select value={c.iso2} onChange={(e) => { setFind(""); go({ country: e.target.value, host: "" }); }}>
                {COUNTRIES.map((x) => (
                  <option key={x.iso2} value={x.iso2} className="bg-[#100F0F]">{flag(x.iso2)} {x.name}</option>
                ))}
              </select>
            </label>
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
          <Panel i={3} className="min-w-0" title={<span className="font-mono break-all">{host}</span>} sub={pages.data?.data.dated ? `Pages this site's own sitemap (${pages.data.data.from}) says changed most recently.` : "Pages from this site's own sitemap."} actions={<button type="button" className="srf-chip !h-7 !text-[12px]" onClick={() => go({ host: "" })}>All sites</button>}>
            {pages.data ? (
              <>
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
                  {d.pages.map((p) => (
                    <li key={p.url} className="cv-row-sm py-2 border-b border-foreground/[0.1] last:border-0">
                      <a href={p.url} target="_blank" rel="noopener noreferrer" onClick={readHere({ url: p.url, title: p.title || pathOf(p.url), source: p.host })} className="block text-[13.5px] hover:underline">{p.title || pathOf(p.url)}</a>
                      <span className="flex justify-between gap-3 font-mono text-[11px] text-foreground/60">
                        <span className="truncate">{p.host}{pathOf(p.url)}</span>
                        <span className="whitespace-nowrap">{ago(p.seen)}</span>
                      </span>
                    </li>
                  ))}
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
        What this is and is not: {d?.source ?? "urlscan.io public scans, last 30 days"}. No public record lists every government site of every nation without a key, so a site no one has scanned will not appear. A site's changed pages come from its own sitemap; sites without one, or without dates in it, are marked so.
      </p>
    </>
  );
}
