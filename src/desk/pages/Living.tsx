import { useMemo, useState } from "react";
import { useFeed, type CountryRow } from "../api";
import { deskRegion, REGIONS, type Region } from "../catalog";
import { exact, exactUsd, flag, median, pct } from "../format";
import { Scatter } from "../viz";
import { BarList, Kpi, Panel, Skeleton, SortTable, Unavailable, type Column } from "../kit";

type Row = CountryRow & { desk: Region };
type View = "cheap" | "safe" | "both";
const n = (r: Row, k: string) => (typeof r[k] === "number" ? (r[k] as number) : null);

/** Percentile rank of v within xs (0 = lowest). */
const rankIn = (xs: number[], v: number) => xs.filter((x) => x < v).length / Math.max(1, xs.length - 1);

/**
 * Cheapest and safest, the simple way: one question at a time, the top of
 * each list first, and every number explained in a line. "Both" blends the
 * two ranks equally, for people deciding where to live.
 */
export default function Living() {
  const feed = useFeed<CountryRow[]>("living");
  const [view, setView] = useState<View>("both");
  const [region, setRegion] = useState<Region | "all">("all");

  const rows: Row[] = useMemo(() => (feed.data?.data ?? []).map((r) => ({ ...r, desk: deskRegion(r.region, r.iso2) })), [feed.data]);
  const inView = useMemo(() => (region === "all" ? rows : rows.filter((r) => r.desk === region)), [rows, region]);

  const scored = useMemo(() => {
    const prices = rows.map((r) => n(r, "priceLevel")).filter((x): x is number => x != null);
    const kills = rows.map((r) => n(r, "homicides")).filter((x): x is number => x != null);
    return inView
      .map((r) => {
        const p = n(r, "priceLevel");
        const h = n(r, "homicides");
        const cheap = p == null ? null : 1 - rankIn(prices, p);
        const safe = h == null ? null : 1 - rankIn(kills, h);
        const both = cheap != null && safe != null ? (cheap + safe) / 2 : null;
        return { ...r, cheap, safe, both } as Row & { cheap: number | null; safe: number | null; both: number | null };
      })
      .filter((r) => (view === "cheap" ? r.cheap != null : view === "safe" ? r.safe != null : r.both != null));
  }, [rows, inView, view]);

  const top = useMemo(() => [...scored].sort((a, b) => (b[view] ?? 0) - (a[view] ?? 0)).slice(0, 15), [scored, view]);
  const best = top[0];

  const columns: Column<(typeof scored)[number]>[] = [
    { key: "name", label: "Country", sort: (r) => r.name, render: (r) => <><span className="srf-name-t"><span className="mr-2">{flag(r.iso2)}</span>{r.name}</span><span className="srf-end">{r.desk}</span></> },
    { key: "both", label: "Overall", right: true, sort: (r) => r.both, render: (r) => (r.both == null ? <span className="srf-dim">—</span> : <span className={view === "both" ? "srf-strong" : ""}>{exact(r.both * 100, 1)}</span>) },
    { key: "priceLevel", label: "Price level", right: true, sort: (r) => n(r, "priceLevel"), render: (r) => (n(r, "priceLevel") == null ? <span className="srf-dim">—</span> : <span className={view === "cheap" ? "srf-strong" : ""}>{exact(n(r, "priceLevel"), 3)}<span className="srf-dim"> · {String(r["priceLevelYear"] ?? "")}</span></span>) },
    { key: "homicides", label: "Homicides / 100k", right: true, sort: (r) => n(r, "homicides"), render: (r) => (n(r, "homicides") == null ? <span className="srf-dim">—</span> : <span className={view === "safe" ? "srf-strong" : ""}>{exact(n(r, "homicides"), 2)}<span className="srf-dim"> · {String(r["homicidesYear"] ?? "")}</span></span>) },
    { key: "incomePpp", label: "Income per person (PPP)", right: true, sort: (r) => n(r, "incomePpp"), render: (r) => exactUsd(n(r, "incomePpp")) },
    { key: "inflation", label: "Inflation", right: true, sort: (r) => n(r, "inflation"), render: (r) => pct(n(r, "inflation"), 2) },
  ];

  if (feed.isLoading) return <Skeleton rows={12} className="srf-card srf-pad" />;
  if (feed.error || !rows.length) return <Panel><Unavailable error={feed.error} onRetry={feed.refetch} /></Panel>;

  const label = view === "cheap" ? "Cheapest to live" : view === "safe" ? "Least violent crime" : "Cheapest and safest";
  return (
    <>
      <Panel i={1}>
        <div className="srf-filters-top">
          <div className="srf-field">
            <p className="srf-flabel">What matters to you?</p>
            <div className="srf-seg" role="group" aria-label="ranking">
              <button type="button" aria-pressed={view === "both"} onClick={() => setView("both")}>Both</button>
              <button type="button" aria-pressed={view === "cheap"} onClick={() => setView("cheap")}>Cheapest to live</button>
              <button type="button" aria-pressed={view === "safe"} onClick={() => setView("safe")}>Least crime</button>
            </div>
          </div>
          <div className="srf-field">
            <p className="srf-flabel">Region</p>
            <div className="srf-chips">
              {(["all", ...REGIONS] as const).map((r) => (
                <button key={r} type="button" className="srf-chip" aria-pressed={region === r} onClick={() => setRegion(r)}>
                  {r === "all" ? "World" : r}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="srf-hint">
          Price level: what the same goods cost there, at market exchange rates, against the middle country of the world (1.000 = the median nation; 0.500 = half its prices).
          Crime: intentional homicides per 100,000 people, the one crime figure recorded the same way in every country. World Bank, latest year for each.
        </p>
      </Panel>

      <section className="srf-kpis" aria-label="headline">
        <Kpi i={2} label={label} value={best ? `${flag(best.iso2)} ${best.name}` : "—"} foot="first in the ranking" />
        <Kpi i={3} label="Median price level" value={exact(median(rows.map((r) => n(r, "priceLevel"))), 3)} foot="1.000 by definition" />
        <Kpi i={4} label="Median homicide rate" value={exact(median(rows.map((r) => n(r, "homicides"))), 2)} foot="per 100,000 people a year" />
        <Kpi i={5} label="Countries ranked" value={exact(scored.length)} foot={region === "all" ? "with data for this ranking" : region} />
      </section>

      <Panel i={4} title="Cost against safety" sub="Every country in view on both at once: further left is cheaper, lower is safer. The answer to 'cheap and safe' is the bottom-left corner.">
        <Scatter
          points={inView.filter((r) => n(r, "priceLevel") != null && n(r, "homicides") != null).map((r) => ({ key: r.iso3, iso2: r.iso2, label: r.name, x: n(r, "priceLevel")!, y: n(r, "homicides")!, href: `/global/country?c=${r.iso2}` }))}
          xLabel="Price level (1 = the middle country)"
          yLabel="Homicides per 100,000"
          xFormat={(v) => exact(v, 2)}
          yFormat={(v) => exact(v, v < 1 ? 2 : 1)}
          logY
          quadrants={["cheap, less safe", "dear, less safe", "dear and safe", "cheap and safe"]}
          me={best?.iso3 ?? null}
        />
      </Panel>

      <Panel i={4} title={label} sub="The top fifteen. The bar is the ranking score: 100 is first in the world.">
        <BarList
          items={top.map((r) => ({
            key: r.iso3,
            label: `${flag(r.iso2)}  ${r.name}`,
            value: (r[view] ?? 0) * 100,
            note: view === "safe" ? `${exact(n(r, "homicides"), 2)} /100k` : view === "cheap" ? `${exact(n(r, "priceLevel"), 3)} price` : `${exact(n(r, "priceLevel"), 2)} · ${exact(n(r, "homicides"), 1)}`,
          }))}
          format={(v) => exact(v, 1)}
        />
      </Panel>

      <Panel i={5} pad={false} title="Every country" sub="Choose a heading to sort. Each figure shows the year it describes.">
        <SortTable rows={scored} columns={columns} rowKey={(r) => r.iso3} initial={{ key: view === "cheap" ? "priceLevel" : view === "safe" ? "homicides" : "both", dir: view === "both" ? -1 : 1 }} search={(r) => `${r.name} ${r.region}`} page={20} />
      </Panel>
    </>
  );
}
