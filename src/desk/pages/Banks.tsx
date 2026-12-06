import { useMemo, useState } from "react";
import { useFeed, type BanksData, type CountryRow, type FxData, type NewsData } from "../api";
import { countryByIso } from "../catalog";
import { compactUsd, flag, median, num, pct } from "../format";
import { AreaChart, Delta, Kpi, LiveBadge, NewsList, Panel, Skeleton, SortTable, Spark, Unavailable, type Column } from "../kit";

const AREA_NAMES: Record<string, string> = { XM: "Euro area", "4T": "Emerging markets", "5R": "Advanced economies" };
const areaName = (a: string) => AREA_NAMES[a] ?? countryByIso.get(a)?.name ?? a;

const FX_NAMES: Record<string, string> = {
  EUR: "Euro",
  GBP: "British pound",
  JPY: "Japanese yen",
  CNY: "Chinese yuan",
  CHF: "Swiss franc",
  CAD: "Canadian dollar",
  AUD: "Australian dollar",
  INR: "Indian rupee",
  BRL: "Brazilian real",
  MXN: "Mexican peso",
  KRW: "South Korean won",
  ZAR: "South African rand",
};

type Policy = BanksData["policy"][number];

/** A dot plot: one row per central bank, a year ago to now, so the direction of the world's money reads at a glance. */
function RateMoves({ rows }: { rows: Policy[] }) {
  const list = [...rows].sort((a, b) => b.latest - a.latest);
  const max = Math.max(1, ...list.flatMap((r) => [r.latest, r.yearAgo]).filter((v) => v < 60));
  const W = 1000, L = 170, R = 60, ROW = 20;
  const x = (v: number) => L + (Math.min(v, max) / max) * (W - L - R);
  const H = list.length * ROW + 30;
  return (
    <div className="viz">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${list.length} central banks' policy rates, a year ago and now`}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={x(max * f)} x2={x(max * f)} y1={4} y2={H - 22} className="viz-grid" />
            <text x={x(max * f)} y={H - 6} className="viz-tick">{pct(max * f, 0)}</text>
          </g>
        ))}
        {list.map((r, k) => {
          const y = 14 + k * ROW;
          const d = r.latest - r.yearAgo;
          const cls = d < -0.01 ? "rate-cut" : d > 0.01 ? "rate-up" : "rate-flat";
          return (
            <g key={r.area} className={cls}>
              <text x={L - 10} y={y + 4} className="viz-tick" textAnchor="end">{areaName(r.area)}</text>
              <line x1={x(r.yearAgo)} x2={x(r.latest)} y1={y} y2={y} className="rate-line" />
              <circle cx={x(r.yearAgo)} cy={y} r={4} className="rate-was" />
              <circle cx={x(r.latest)} cy={y} r={5} className="rate-now" />
              <text x={Math.max(x(r.latest), x(r.yearAgo)) + 10} y={y + 4} className="viz-cell-value">{pct(r.latest, 2)}</text>
              <title>{`${areaName(r.area)}: ${pct(r.yearAgo, 2)} a year ago, ${pct(r.latest, 2)} now`}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function Banks() {
  const banks = useFeed<BanksData>("banks");
  const fx = useFeed<FxData>("fx");
  const cb = useFeed<NewsData>("news", { wire: "centralbanks" });
  const big = useFeed<NewsData>("news", { q: 'JPMorgan OR HSBC OR "Goldman Sachs" OR UBS OR BNP Paribas OR "Bank of America" OR ICBC OR Citigroup', w: "2d" });
  const multi = useFeed<NewsData>("news", { q: 'IMF OR "World Bank" OR "Bank for International Settlements" OR "Basel III"', w: "7d" });
  const [ccy, setCcy] = useState("EUR");

  const policy = useMemo(() => (banks.data?.data.policy ?? []).filter((p) => !/^\d/.test(p.area)), [banks.data]);
  const table = useMemo(() => (banks.data?.data.table ?? []).filter((r) => r.capital != null || r.npl != null || r.lending != null || r.reserves != null), [banks.data]);
  const hikes = policy.filter((p) => p.latest > p.yearAgo + 0.01).length;
  const cuts = policy.filter((p) => p.latest < p.yearAgo - 0.01).length;
  const series = fx.data?.data.series[ccy] ?? [];
  const n = (r: CountryRow, k: string) => (typeof r[k] === "number" ? (r[k] as number) : null);

  const policyCols: Column<Policy>[] = [
    {
      key: "area",
      label: "Central bank of",
      sort: (r) => areaName(r.area),
      render: (r) => (
        <>
          <span className="srf-name-t">
            <span className="mr-2">{flag(r.area)}</span>
            {areaName(r.area)}
          </span>
          <span className="srf-end">as of {r.period}</span>
        </>
      ),
    },
    { key: "latest", label: "Policy rate", right: true, sort: (r) => r.latest, render: (r) => <span className="srf-strong">{pct(r.latest, 2)}</span> },
    {
      key: "chg",
      label: "12-month move",
      right: true,
      sort: (r) => r.latest - r.yearAgo,
      render: (r) => {
        const d = r.latest - r.yearAgo;
        return <span className={Math.abs(d) < 0.01 ? "srf-dim" : d > 0 ? "srf-bad" : "srf-good"}>{Math.abs(d) < 0.01 ? "held" : `${d > 0 ? "+" : "−"}${Math.abs(d * 100).toFixed(0)} bp`}</span>;
      },
    },
    { key: "trend", label: "Path", render: (r) => <span className="inline-block w-28"><Spark values={r.series} trend="lit" className="!m-0 !w-28 !h-7" /></span> },
  ];

  const bankCols: Column<CountryRow>[] = [
    { key: "name", label: "Banking system", sort: (r) => r.name, render: (r) => <span className="srf-name-t"><span className="mr-2">{flag(r.iso2)}</span>{r.name}</span> },
    { key: "capital", label: "Capital / assets", right: true, sort: (r) => n(r, "capital"), render: (r) => pct(n(r, "capital")) },
    {
      key: "npl",
      label: "Bad loans",
      right: true,
      sort: (r) => n(r, "npl"),
      render: (r) => {
        const v = n(r, "npl");
        return v == null ? <span className="srf-dim">—</span> : <span className={v > 8 ? "srf-bad" : v > 4 ? "" : "srf-good"}>{pct(v)}</span>;
      },
    },
    { key: "lending", label: "Lending rate", right: true, sort: (r) => n(r, "lending"), render: (r) => pct(n(r, "lending"), 2) },
    { key: "realRate", label: "Real rate", right: true, sort: (r) => n(r, "realRate"), render: (r) => pct(n(r, "realRate"), 2) },
    { key: "credit", label: "Private credit", right: true, sort: (r) => n(r, "credit"), render: (r) => pct(n(r, "credit"), 0) },
    { key: "broadMoney", label: "Broad money", right: true, sort: (r) => n(r, "broadMoney"), render: (r) => pct(n(r, "broadMoney"), 0) },
    { key: "reserves", label: "Reserves incl. gold", right: true, sort: (r) => n(r, "reserves"), render: (r) => compactUsd(n(r, "reserves")) },
  ];

  return (
    <>
      <section className="srf-kpis six" aria-label="key figures">
        <Kpi i={1} label="Banks tracked" value={policy.length || "—"} foot="BIS policy-rate series" />
        <Kpi i={2} label="Median policy rate" value={pct(median(policy.map((p) => p.latest)), 2)} foot={policy.length ? `a year ago ${pct(median(policy.map((p) => p.yearAgo)), 2)}` : "—"} />
        <Kpi i={3} label="Cut in 12 months" value={cuts || (policy.length ? 0 : "—")} foot={<span className="srf-good">easing</span>} />
        <Kpi i={4} label="Raised in 12 months" value={hikes || (policy.length ? 0 : "—")} foot={<span className="srf-bad">tightening</span>} />
        <Kpi i={5} label="Median bad-loan ratio" value={pct(median(table.map((r) => n(r, "npl"))))} foot="of gross loans" />
        <Kpi i={6} label="Global reserves" value={compactUsd(table.reduce((s, r) => s + (n(r, "reserves") ?? 0), 0) || null)} foot="incl. gold, World Bank" />
      </section>

      {policy.length > 0 && (
        <Panel i={2} title="Where rates went in a year" sub="Each central bank's policy rate a year ago (hollow) and now (filled), highest first. Green arrows cut, red arrows raised.">
          <RateMoves rows={policy} />
        </Panel>
      )}

      <div className="grid gap-[18px] lg:grid-cols-[1.25fr_1fr]">
        <Panel i={2} pad={false} title="Policy rates" sub="Every central bank the Bank for International Settlements publishes, with the last twelve months.">
          {banks.isLoading ? (
            <div className="p-6"><Skeleton rows={8} /></div>
          ) : policy.length ? (
            <SortTable rows={policy} columns={policyCols} rowKey={(r) => r.area} initial={{ key: "latest", dir: -1 }} search={(r) => areaName(r.area)} page={12} />
          ) : (
            <div className="p-6"><Unavailable error={banks.error ?? new Error("The BIS series did not load.")} onRetry={banks.refetch} /></div>
          )}
        </Panel>
        <Panel
          i={3}
          title="The dollar against the world"
          sub="Units of each currency per US dollar, from the European Central Bank's own reference-rate file, last 90 days."
          actions={<LiveBadge at={fx.data?.at} fetching={fx.isFetching} />}
        >
          {fx.isLoading ? (
            <Skeleton rows={8} />
          ) : fx.error ? (
            <Unavailable error={fx.error} onRetry={fx.refetch} />
          ) : (
            <>
              <div className="srf-chips mb-4">
                {Object.keys(FX_NAMES).map((c) => (
                  <button key={c} type="button" className="srf-chip" aria-pressed={ccy === c} onClick={() => setCcy(c)}>
                    {c}
                  </button>
                ))}
              </div>
              {series.length > 1 && (
                <AreaChart series={[{ label: `USD/${ccy}`, points: series.map(([d, v]) => [Date.parse(d), v]) }]} format={(v) => num(v, v > 100 ? 1 : 4)} height={230} />
              )}
              <ul className="mt-4 grid grid-cols-2 gap-x-6">
                {Object.keys(FX_NAMES).map((c) => {
                  const s = fx.data?.data.series[c] ?? [];
                  const ch = s.length > 1 ? (s[s.length - 1][1] / s[0][1] - 1) * 100 : null;
                  return (
                    <li key={c} className="flex items-center justify-between py-1.5 border-b border-foreground/[0.05] text-[13px]">
                      <span className="text-foreground/60">{FX_NAMES[c]}</span>
                      <span className="flex items-center gap-3">
                        <span className="font-mono">{num(fx.data?.data.rates[c], (fx.data?.data.rates[c] ?? 0) > 100 ? 1 : 4)}</span>
                        <Delta value={ch} invert />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Panel>
      </div>

      <Panel i={4} pad={false} title="Banking systems" sub="Capital, asset quality, rates, credit depth and reserves — latest year each country has reported to the World Bank.">
        {banks.isLoading ? <div className="p-6"><Skeleton rows={10} /></div> : <SortTable rows={table} columns={bankCols} rowKey={(r) => r.iso3} initial={{ key: "reserves", dir: -1 }} search={(r) => `${r.name} ${r.region}`} page={15} />}
      </Panel>

      <div className="srf-cards3">
        <Panel i={5} title="Central banks" sub="Press releases from the Fed, the ECB, the Bank of England and the BIS — their own feeds." actions={<LiveBadge at={cb.data?.at} fetching={cb.isFetching} />}>
          <NewsList items={cb.data?.data.items} loading={cb.isLoading} error={cb.error} onRetry={cb.refetch} limit={8} dense />
        </Panel>
        <Panel i={6} title="Global banks" sub="The largest lenders and dealers.">
          <NewsList items={big.data?.data.items} loading={big.isLoading} error={big.error} onRetry={big.refetch} limit={8} dense />
        </Panel>
        <Panel i={7} title="IMF, World Bank, BIS" sub="The multilateral institutions.">
          <NewsList items={multi.data?.data.items} loading={multi.isLoading} error={multi.error} onRetry={multi.refetch} limit={8} dense />
        </Panel>
      </div>
    </>
  );
}
