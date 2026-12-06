import { possessive } from "../rank";
import { useMemo, useState } from "react";
import { useFeed, type CountryRow, type NewsData } from "../api";
import { COUNTRIES, TECH_TOPICS, countryByIso, gdeltCountry } from "../catalog";
import { compact, flag, int, median, pct } from "../format";
import { BarList, Kpi, LiveBadge, NewsList, Panel, Skeleton, SortTable, Unavailable, type Column } from "../kit";

const FOCUS = ["US", "CN", "JP", "KR", "TW", "DE", "GB", "FR", "IN", "IL", "SG", "AE", "CA", "NL", "SE", "BR"];

const MEASURES: { key: string; label: string; show: (v: number) => string }[] = [
  { key: "rnd", label: "R&D % GDP", show: (v) => pct(v, 1) },
  { key: "researchers", label: "Researchers / M", show: (v) => int(v) },
  { key: "hightech", label: "High-tech exports", show: (v) => pct(v, 0) },
  { key: "patents", label: "Patents", show: (v) => compact(v) },
  { key: "articles", label: "Science papers", show: (v) => compact(v) },
  { key: "internet", label: "Online", show: (v) => pct(v, 0) },
];

/** Countries × measures, each cell shaded by its percentile among every country reporting that measure. */
function HeatGrid({ rows, all, onPick, active }: { rows: CountryRow[]; all: CountryRow[]; onPick: (iso: string) => void; active: string }) {
  const num = (r: CountryRow, k: string) => (typeof r[k] === "number" ? (r[k] as number) : null);
  const pctile = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const x of MEASURES) m.set(x.key, all.map((r) => num(r, x.key)).filter((v): v is number => v != null).sort((a, b) => a - b));
    return (k: string, v: number) => { const list = m.get(k)!; let i = 0; while (i < list.length && list[i]! <= v) i++; return list.length ? i / list.length : 0; };
  }, [all]);
  const sorted = [...rows].sort((a, b) => (num(b, "rnd") ?? 0) - (num(a, "rnd") ?? 0));
  return (
    <div className="srf-xscroll">
      <table className="heat">
        <thead><tr><th scope="col">Country</th>{MEASURES.map((m) => <th key={m.key} scope="col">{m.label}</th>)}</tr></thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.iso2} className={r.iso2 === active ? "is-active" : undefined}>
              <th scope="row"><button type="button" onClick={() => onPick(r.iso2)}>{flag(r.iso2)} {r.name}</button></th>
              {MEASURES.map((m) => {
                const v = num(r, m.key);
                const p = v == null ? null : pctile(m.key, v);
                return (
                  <td key={m.key} style={p == null ? undefined : { background: `rgb(225 179 99 / ${(0.06 + 0.6 * p * p).toFixed(3)})` }} title={p == null ? "not reported" : `top ${Math.max(1, Math.round((1 - p) * 100))}% of countries`}>
                    {v == null ? <span className="srf-dim">—</span> : m.show(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Technology() {
  const [topic, setTopic] = useState<(typeof TECH_TOPICS)[number]["id"] | "all">("all");
  const [iso, setIso] = useState("");
  const tech = useFeed<CountryRow[]>("tech");
  const t = TECH_TOPICS.find((x) => x.id === topic);
  const country = countryByIso.get(iso);
  const base = t ? t.q : "technology OR innovation OR semiconductor OR startup OR research";
  // A nation's own press on its technology; the world view is the tech
  // publishers' own feeds unless a field is chosen.
  const params: Record<string, string> = country ? { q: base, sc: gdeltCountry(country), w: "2d" } : t ? { q: base, w: "2d" } : { wire: "tech" };
  const feed = useFeed<NewsData>("news", params);
  const policy = useFeed<NewsData>("news", { q: '"technology regulation" OR "export controls" OR "digital policy" OR "AI act"', ...(country ? { sc: gdeltCountry(country) } : {}), w: "7d" });

  const rows = useMemo(() => (tech.data?.data ?? []).filter((r) => r.rnd != null || r.researchers != null || r.hightech != null), [tech.data]);
  const n = (r: CountryRow, k: string) => (typeof r[k] === "number" ? (r[k] as number) : null);
  const topRnd = useMemo(() => [...rows].filter((r) => n(r, "rnd") != null).sort((a, b) => n(b, "rnd")! - n(a, "rnd")!).slice(0, 12), [rows]);
  const picked = rows.find((r) => r.iso2 === iso);

  const cols: Column<CountryRow>[] = [
    { key: "name", label: "Country", sort: (r) => r.name, render: (r) => <span className="srf-name-t"><span className="mr-2">{flag(r.iso2)}</span>{r.name}</span> },
    { key: "rnd", label: "R&D spend", right: true, sort: (r) => n(r, "rnd"), render: (r) => pct(n(r, "rnd"), 2) },
    { key: "researchers", label: "Researchers / M", right: true, sort: (r) => n(r, "researchers"), render: (r) => int(n(r, "researchers")) },
    { key: "hightech", label: "High-tech exports", right: true, sort: (r) => n(r, "hightech"), render: (r) => pct(n(r, "hightech")) },
    { key: "patents", label: "Resident patents", right: true, sort: (r) => n(r, "patents"), render: (r) => compact(n(r, "patents")) },
    { key: "articles", label: "Science articles", right: true, sort: (r) => n(r, "articles"), render: (r) => compact(n(r, "articles")) },
    { key: "internet", label: "Online", right: true, sort: (r) => n(r, "internet"), render: (r) => pct(n(r, "internet"), 0) },
  ];

  return (
    <>
      <Panel i={1}>
        <div className="srf-filters-top">
          <div className="srf-field min-w-0">
            <p className="srf-flabel">Field</p>
            <div className="srf-chips">
              <button type="button" className="srf-chip" aria-pressed={topic === "all"} onClick={() => setTopic("all")}>
                Everything
              </button>
              {TECH_TOPICS.map((x) => (
                <button key={x.id} type="button" className="srf-chip" aria-pressed={topic === x.id} onClick={() => setTopic(x.id)}>
                  {x.label}
                </button>
              ))}
            </div>
          </div>
          <div className="srf-field">
            <p className="srf-flabel">Nation</p>
            <label className="srf-search">
              <span className="srf-sr">Country</span>
              <select value={iso} onChange={(e) => setIso(e.target.value)} className="w-full bg-transparent">
                <option value="" className="bg-[#100F0F]">The whole world</option>
                {COUNTRIES.map((c) => (
                  <option key={c.iso2} value={c.iso2} className="bg-[#100F0F]">
                    {flag(c.iso2)} {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="srf-chips mt-4">
          {FOCUS.map((c) => (
            <button key={c} type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={iso === c} onClick={() => setIso(iso === c ? "" : c)}>
              {flag(c)} {countryByIso.get(c)?.name}
            </button>
          ))}
        </div>
      </Panel>

      {picked && (
        <section className="srf-kpis six" aria-label={`${picked.name} indicators`}>
          <Kpi i={2} label="R&D spending" value={pct(n(picked, "rnd"), 2)} foot={`of GDP · ${picked.rndYear ?? ""}`} />
          <Kpi i={3} label="Researchers" value={int(n(picked, "researchers"))} foot="per million people" />
          <Kpi i={4} label="High-tech exports" value={pct(n(picked, "hightech"))} foot="of manufactured exports" />
          <Kpi i={5} label="Patents" value={compact(n(picked, "patents"))} foot="resident applications" />
          <Kpi i={6} label="Science articles" value={compact(n(picked, "articles"))} foot="per year" />
          <Kpi i={7} label="Online" value={pct(n(picked, "internet"), 0)} foot="of population" />
        </section>
      )}

      <div className="grid gap-[18px] lg:grid-cols-[1.4fr_1fr]">
        <Panel
          i={3}
          title={`${t ? t.label : "Technology"} · ${country ? country.name : "worldwide"}`}
          sub={country ? `Reported by ${possessive(country.name)} own press, last 48 hours.` : feed.data ? `From ${feed.data.data.via}.` : "From the publishers' own feeds."}
          actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} />}
        >
          <NewsList items={feed.data?.data.items} loading={feed.isLoading} error={feed.error} onRetry={feed.refetch} limit={16} lead />
        </Panel>
        <div className="flex flex-col gap-[18px]">
          <Panel i={4} title="Who spends on research" sub="Gross R&D expenditure, % of GDP. World Bank, latest year.">
            {tech.isLoading ? <Skeleton rows={8} /> : tech.error ? <Unavailable error={tech.error} onRetry={tech.refetch} /> : (
              <>
                <BarList items={topRnd.map((r) => ({ key: r.iso2, label: `${flag(r.iso2)}  ${r.name}`, value: n(r, "rnd")! }))} format={(v) => pct(v, 2)} onPick={setIso} active={iso} />
                <p className="srf-hint">World median {pct(median(rows.map((r) => n(r, "rnd"))), 2)}.</p>
              </>
            )}
          </Panel>
          <Panel i={5} title="Policy & regulation" sub="Rules being written for technology, last week.">
            <NewsList items={policy.data?.data.items} loading={policy.isLoading} error={policy.error} onRetry={policy.refetch} limit={6} dense />
          </Panel>
        </div>
      </div>

      {!tech.isLoading && rows.length > 0 && (
        <Panel i={6} title="Strengths at a glance" sub="The sixteen technology nations on six measures. Brighter is higher among every country that reports it; choose a name to focus the desk on it.">
          <HeatGrid rows={rows.filter((r) => FOCUS.includes(r.iso2))} all={rows} onPick={setIso} active={iso} />
        </Panel>
      )}

      <Panel i={6} pad={false} title="National innovation capacity" sub="Every country with research indicators. Choose a row to focus the desk on it.">
        {tech.isLoading ? <div className="p-6"><Skeleton rows={10} /></div> : (
          <SortTable rows={rows} columns={cols} rowKey={(r) => r.iso3} initial={{ key: "rnd", dir: -1 }} search={(r) => r.name} onRow={(r) => { setIso(r.iso2); window.scrollTo({ top: 0, behavior: "smooth" }); }} activeKey={picked?.iso3} page={15} />
        )}
      </Panel>
    </>
  );
}
