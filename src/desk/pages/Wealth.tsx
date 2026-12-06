import { useMemo, useState } from "react";
import { useFeed, type CountryRow, type WealthData } from "../api";
import { deskRegion, REGIONS, type Region } from "../catalog";
import { compactUsd, exactUsd, flag, pct } from "../format";
import { ValueMap } from "../viz";
import { BarList, Donut, Kpi, Panel, Skeleton, SortTable, TweenNumber, Unavailable, type Column } from "../kit";

type Row = CountryRow & { desk: Region; liquid: number | null };
type Measure = "equity" | "liquid" | "reserves";

const MEASURES: { id: Measure; label: string; what: string }[] = [
  { id: "equity", label: "Equity wealth", what: "market value of every listed domestic company" },
  { id: "liquid", label: "Liquid wealth", what: "broad money: currency in circulation plus bank deposits" },
  { id: "reserves", label: "Reserves", what: "central-bank reserves, gold included" },
];

const n = (r: Row, k: string) => (typeof r[k] === "number" ? (r[k] as number) : null);

/**
 * The world's measured wealth, exactly: every figure is the full number the
 * World Bank publishes (or, for liquid wealth, broad money's share of GDP
 * multiplied by GDP), with the year it describes. Annual data: it is as live
 * as the source, refreshed whenever the World Bank publishes.
 */
export default function Wealth() {
  const feed = useFeed<WealthData>("wealth");
  const [measure, setMeasure] = useState<Measure>("equity");
  const [region, setRegion] = useState<Region | "all">("all");

  const rows: Row[] = useMemo(
    () => (feed.data?.data.table ?? []).map((r) => ({ ...(r as Row), desk: deskRegion(r.region, r.iso2) })),
    [feed.data],
  );
  const inView = useMemo(() => (region === "all" ? rows : rows.filter((r) => r.desk === region)), [rows, region]);
  const world = feed.data?.data.world;
  const cfg = MEASURES.find((m) => m.id === measure)!;
  const total = world ? world[measure] : 0;

  const top = useMemo(
    () => [...inView].filter((r) => n(r, measure) != null).sort((a, b) => n(b, measure)! - n(a, measure)!).slice(0, 15),
    [inView, measure],
  );
  const byRegion = useMemo(
    () => REGIONS.map((reg) => ({ label: reg, value: rows.filter((r) => r.desk === reg).reduce((s, r) => s + (n(r, measure) ?? 0), 0) })).filter((x) => x.value > 0),
    [rows, measure],
  );

  const columns: Column<Row>[] = [
    {
      key: "name",
      label: "Country",
      sort: (r) => r.name,
      render: (r) => (
        <>
          <span className="srf-name-t"><span className="mr-2">{flag(r.iso2)}</span>{r.name}</span>
          <span className="srf-end">{r.desk}</span>
        </>
      ),
    },
    { key: "equity", label: "Equity wealth", right: true, sort: (r) => n(r, "equity"), render: (r) => (n(r, "equity") == null ? <span className="srf-dim">—</span> : <span className={measure === "equity" ? "srf-strong" : ""}>{exactUsd(n(r, "equity"))}<span className="srf-dim"> · {r.equityYear}</span></span>) },
    { key: "liquid", label: "Liquid wealth", right: true, sort: (r) => n(r, "liquid"), render: (r) => (n(r, "liquid") == null ? <span className="srf-dim">—</span> : <span className={measure === "liquid" ? "srf-strong" : ""}>{exactUsd(n(r, "liquid"))}<span className="srf-dim"> · {r.liquidYear}</span></span>) },
    { key: "reserves", label: "Reserves", right: true, sort: (r) => n(r, "reserves"), render: (r) => (n(r, "reserves") == null ? <span className="srf-dim">—</span> : <span className={measure === "reserves" ? "srf-strong" : ""}>{exactUsd(n(r, "reserves"))}</span>) },
    { key: "share", label: "Share of world", right: true, sort: (r) => n(r, measure), render: (r) => (n(r, measure) != null && total ? pct((n(r, measure)! / total) * 100, 2) : "—") },
    { key: "perHead", label: "Per person", right: true, sort: (r) => (n(r, measure) != null && n(r, "population") ? n(r, measure)! / n(r, "population")! : null), render: (r) => (n(r, measure) != null && n(r, "population") ? exactUsd(n(r, measure)! / n(r, "population")!) : "—") },
  ];

  if (feed.isLoading) return <Skeleton rows={12} className="srf-card srf-pad" />;
  if (feed.error || !world) return <Panel><Unavailable error={feed.error} onRetry={feed.refetch} /></Panel>;

  return (
    <>
      <section className="srf-kpis" aria-label="the world">
        <Kpi i={1} label="World equity wealth" value={<span title={exactUsd(world.equity)}><TweenNumber value={world.equity} format={compactUsd} /></span>} foot={`${exactUsd(world.equity)} · listed companies · ${world.equityYear ?? "latest"}`} />
        <Kpi i={2} label="World liquid wealth" value={<span title={exactUsd(world.liquid)}><TweenNumber value={world.liquid} format={compactUsd} /></span>} foot={`${exactUsd(world.liquid)} · broad money · ${world.liquidYear ?? "latest"}`} />
        <Kpi i={3} label="World reserves" value={<span title={exactUsd(world.reserves)}><TweenNumber value={world.reserves} format={compactUsd} /></span>} foot={`${exactUsd(world.reserves)} · incl. gold · ${world.reservesYear ?? "latest"}`} />
        <Kpi i={4} label="Per person on earth" value={<TweenNumber value={world.population ? (world.equity + world.liquid) / world.population : null} format={exactUsd} />} foot="equity + liquid, divided by everyone" />
      </section>

      <Panel i={2}>
        <div className="srf-filters-top">
          <div className="srf-field">
            <p className="srf-flabel">Measure</p>
            <div className="srf-seg" role="group" aria-label="measure">
              {MEASURES.map((m) => (
                <button key={m.id} type="button" aria-pressed={measure === m.id} onClick={() => setMeasure(m.id)}>
                  {m.label}
                </button>
              ))}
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
          {cfg.label}: {cfg.what}. Exact figures from the World Bank, each country's latest reported year. No private estimates are used.
        </p>
      </Panel>

      <div className="grid gap-[18px] lg:grid-cols-[1.3fr_1fr]">
        <Panel i={3} title={`Largest ${cfg.label.toLowerCase()}`} sub="Exact, in US dollars.">
          <BarList items={top.map((r) => ({ key: r.iso3, label: `${flag(r.iso2)}  ${r.name}`, value: n(r, measure)!, note: total ? pct((n(r, measure)! / total) * 100, 1) : "" }))} format={exactUsd} />
        </Panel>
        <Panel i={4} title="Where it sits" sub={`${cfg.label} by region.`}>
          <Donut items={byRegion} format={compactUsd} center={cfg.label.toLowerCase()} />
        </Panel>
      </div>

      <Panel i={4} title={`${cfg.label} per person`} sub="Totals favour big countries; per person shows how rich each place is for the people in it.">
        <ValueMap
          values={new Map(inView.filter((r) => n(r, measure) != null && n(r, "population")).map((r) => [r.iso2, n(r, measure)! / n(r, "population")!]))}
          format={exactUsd}
          label={`${cfg.label} per person, US$`}
          hrefOf={(iso) => `/global/country?c=${iso}`}
        />
      </Panel>

      <Panel i={5} pad={false} title="Every country" sub="Choose a heading to sort. The year each figure describes is beside it.">
        <SortTable rows={inView} columns={columns} rowKey={(r) => r.iso3} initial={{ key: measure, dir: -1 }} search={(r) => `${r.name} ${r.region}`} page={20} />
      </Panel>
    </>
  );
}
