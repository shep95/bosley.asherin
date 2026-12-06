import { useMemo, useState } from "react";
import { useFeed, type CountryRow, type NewsData } from "../api";
import { countryByIso, deskRegion, gdeltCountry, REGIONS, type Region } from "../catalog";
import { compact, compactUsd, flag, median, pct, usd } from "../format";
import { Scatter, Treemap } from "../viz";
import { BarList, Kpi, LiveBadge, NewsList, Panel, Skeleton, SortTable, Unavailable, type Column } from "../kit";

type Metric = "gdp" | "growth" | "perCapita" | "inflation" | "unemployment" | "debt" | "population" | "trade";

const METRICS: { id: Metric; label: string; fmt: (v: number) => string; note: string }[] = [
  { id: "gdp", label: "GDP", fmt: compactUsd, note: "current US$" },
  { id: "growth", label: "Real growth", fmt: (v) => pct(v), note: "annual %" },
  { id: "perCapita", label: "GDP per person", fmt: (v) => usd(v, 0), note: "current US$" },
  { id: "inflation", label: "Inflation", fmt: (v) => pct(v), note: "consumer prices, annual %" },
  { id: "unemployment", label: "Unemployment", fmt: (v) => pct(v), note: "% of labour force" },
  { id: "debt", label: "Government debt", fmt: (v) => pct(v, 0), note: "% of GDP" },
  { id: "population", label: "Population", fmt: compact, note: "people" },
  { id: "trade", label: "Trade openness", fmt: (v) => pct(v, 0), note: "% of GDP" },
];

type Row = CountryRow & { desk: Region };

function CountryFile({ row }: { row: Row }) {
  const c = countryByIso.get(row.iso2);
  // The country's own press on its own economy.
  const news = useFeed<NewsData>(
    "news",
    c ? { q: 'economy OR finance OR budget OR inflation OR "central bank"', sc: gdeltCountry(c), w: "2d" } : { q: `"${row.name}" (economy OR finance OR budget)`, w: "2d" },
  );
  return (
    <Panel
      i={1}
      title={
        <span className="flex items-center gap-3">
          <span className="text-[28px] leading-none">{flag(row.iso2)}</span>
          {row.name}
        </span>
      }
      sub={`${row.region} · ${row.income}${row.capital ? ` · capital ${row.capital}` : ""}`}
      actions={<LiveBadge at={news.data?.at} fetching={news.isFetching} />}
    >
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px rounded-xl overflow-hidden border border-foreground/[0.07] bg-foreground/[0.07] mb-5">
        {METRICS.map((m) => {
          const v = row[m.id] as number | null;
          return (
            <div key={m.id} className="bg-[rgb(206_205_195/0.05)] backdrop-blur-xl p-3">
              <dt className="text-[10.5px] uppercase tracking-[0.14em] text-foreground/40">{m.label}</dt>
              <dd className="mt-1 font-display text-[20px] tracking-[-0.02em]">{v == null ? "—" : m.fmt(v)}</dd>
              <dd className="text-[10.5px] font-mono text-foreground/30">{(row[`${m.id}Year`] as string) ?? ""}</dd>
            </div>
          );
        })}
      </dl>
      <p className="eyebrow mb-1">from {row.name}&apos;s own press · last 48 hours</p>
      <NewsList items={news.data?.data.items} loading={news.isLoading} error={news.error} onRetry={news.refetch} limit={8} dense />
    </Panel>
  );
}

export default function Countries() {
  const macro = useFeed<CountryRow[]>("macro");
  const [metric, setMetric] = useState<Metric>("gdp");
  const [regions, setRegions] = useState<Region[]>([]);
  const [picked, setPicked] = useState<string | null>("USA");

  const rows: Row[] = useMemo(() => (macro.data?.data ?? []).map((r) => ({ ...r, desk: deskRegion(r.region, r.iso2) })), [macro.data]);
  const inView = useMemo(() => (regions.length ? rows.filter((r) => regions.includes(r.desk)) : rows), [rows, regions]);
  const cfg = METRICS.find((m) => m.id === metric)!;
  const val = (r: Row, k: Metric = metric) => (typeof r[k] === "number" ? (r[k] as number) : null);

  const top = useMemo(
    () =>
      inView
        .filter((r) => val(r) != null)
        .sort((a, b) => (val(b) ?? 0) - (val(a) ?? 0))
        .slice(0, 12),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inView, metric],
  );

  const byRegion = useMemo(
    () =>
      REGIONS.map((reg) => ({
        label: reg,
        value: rows.filter((r) => r.desk === reg).reduce((s, r) => s + (val(r, "gdp") ?? 0), 0),
      })).filter((x) => x.value > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows],
  );

  const totalGdp = inView.reduce((s, r) => s + (val(r, "gdp") ?? 0), 0);
  const selected = rows.find((r) => r.iso3 === picked) ?? null;

  const toggle = (r: Region) => setRegions((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));

  const columns: Column<Row>[] = [
    {
      key: "name",
      label: "Country",
      sort: (r) => r.name,
      render: (r) => (
        <>
          <span className="srf-name-t">
            <span className="mr-2">{flag(r.iso2)}</span>
            {r.name}
          </span>
          <span className="srf-end">{r.desk}</span>
        </>
      ),
    },
    ...METRICS.map<Column<Row>>((m) => ({
      key: m.id,
      label: m.label,
      right: true,
      sort: (r) => val(r, m.id),
      render: (r) => (val(r, m.id) == null ? <span className="srf-dim">—</span> : <span className={m.id === metric ? "srf-strong" : ""}>{m.fmt(val(r, m.id)!)}</span>),
    })),
  ];

  if (macro.isLoading) return <Skeleton rows={12} className="srf-card srf-pad" />;
  if (macro.error || !rows.length) return <Panel><Unavailable error={macro.error} onRetry={macro.refetch} /></Panel>;

  return (
    <>
      <Panel i={1} pad>
        <div className="srf-filters-top">
          <div className="srf-field min-w-0">
            <p className="srf-flabel">Measure</p>
            <div className="srf-xscroll">
              <div role="group" aria-label="measure" className="srf-seg">
                {METRICS.map((m) => (
                  <button key={m.id} type="button" aria-pressed={metric === m.id} onClick={() => setMetric(m.id)}>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="srf-field">
            <p className="srf-flabel">Regions</p>
            <div className="srf-chips">
              <button type="button" className="srf-chip" aria-pressed={!regions.length} onClick={() => setRegions([])}>
                World <span className="srf-chip-n">{rows.length}</span>
              </button>
              {REGIONS.map((r) => (
                <button key={r} type="button" className="srf-chip" aria-pressed={regions.includes(r)} onClick={() => toggle(r)}>
                  {r} <span className="srf-chip-n">{rows.filter((x) => x.desk === r).length}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="srf-hint">Latest year each country has reported to the World Bank. Figures refresh twice a day.</p>
      </Panel>

      <section className="srf-kpis six" aria-label="aggregates">
        <Kpi i={2} label="Economies in view" value={inView.length} foot={regions.length ? regions.join(", ") : "all regions"} />
        <Kpi i={3} label="Combined GDP" value={compactUsd(totalGdp)} foot="nominal US$" />
        <Kpi i={4} label="Median growth" value={pct(median(inView.map((r) => val(r, "growth"))))} foot="real GDP" />
        <Kpi i={5} label="Median inflation" value={pct(median(inView.map((r) => val(r, "inflation"))))} foot="consumer prices" />
        <Kpi i={6} label="Median jobless" value={pct(median(inView.map((r) => val(r, "unemployment"))))} foot="ILO estimate" />
        <Kpi i={7} label="Median debt" value={pct(median(inView.map((r) => val(r, "debt"))), 0)} foot="central govt, % GDP" />
      </section>

      <div className="grid gap-[18px] lg:grid-cols-[1.3fr_1fr]">
        <Panel i={3} title={`Top twelve · ${cfg.label}`} sub={`Highest in view, ${cfg.note}. Choose one to open its file.`}>
          <BarList
            items={top.map((r) => ({ key: r.iso3, label: `${flag(r.iso2)}  ${r.name}`, value: val(r)! }))}
            format={cfg.fmt}
            onPick={setPicked}
            active={picked}
          />
        </Panel>
        <Panel i={4} title="Who makes the world's output" sub="Each economy in view as an area of the combined GDP, nominal US$. Choose one to open its file.">
          <Treemap cells={inView.filter((r) => val(r, "gdp") != null).map((r) => ({ key: r.iso3, label: r.name, value: val(r, "gdp")!, group: r.desk, href: `/global/country?c=${r.iso2}` }))} format={compactUsd} />
        </Panel>
      </div>

      <Panel i={5} title="Growth against inflation" sub="Every economy in view, on both at once. Up and to the left is growing with steady prices.">
        <Scatter
          points={inView.filter((r) => val(r, "growth") != null && val(r, "inflation") != null).map((r) => ({ key: r.iso3, iso2: r.iso2, label: r.name, x: val(r, "inflation")!, y: val(r, "growth")!, href: `/global/country?c=${r.iso2}` }))}
          xLabel="Inflation, %"
          yLabel="Real growth, %"
          xFormat={(v) => pct(v, 1)}
          yFormat={(v) => pct(v, 1)}
          quadrants={["growing, steady prices", "growing, prices rising", "slow, prices rising", "slow, steady prices"]}
          me={selected?.iso3 ?? null}
        />
      </Panel>

      <div id="country-file" className="scroll-mt-32">{selected && <CountryFile key={selected.iso3} row={selected} />}</div>

      <Panel i={5} pad={false} title="Every economy" sub="Choose a column to sort, a row to open the country's file and live headlines.">
        <SortTable
          rows={inView}
          columns={columns}
          rowKey={(r) => r.iso3}
          initial={{ key: metric, dir: -1 }}
          search={(r) => `${r.name} ${r.region} ${r.capital}`}
          onRow={(r) => {
            setPicked(r.iso3);
            requestAnimationFrame(() => document.getElementById("country-file")?.scrollIntoView({ behavior: "smooth", block: "start" }));
          }}
          activeKey={picked}
          page={20}
        />
      </Panel>
    </>
  );
}
