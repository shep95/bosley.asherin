import { homeCountry } from "../home";
import { useMemo } from "react";
import { useFeed, type CountryRow, type NewsData, type WealthData } from "../api";
import { COUNTRIES, countryByIso } from "../catalog";
import { CURRENCY } from "../currencies";
import { exact, exactUsd, flag, pct } from "../format";
import { NewsList, Panel, Skeleton } from "../kit";
import { INDEXES } from "../markets";
import { useSearchParams } from "../nav";
import { OUTLETS } from "../outlets";
import { PinButton } from "../pins";
import { ShareButton } from "../share";
import { CHANNELS } from "../streams";
import { ChartPanel } from "./Charts";
import { Connected } from "./CountryLinks";

type Row = Record<string, string | number | null> | undefined;
const num = (r: Row, k: string) => (r && typeof r[k] === "number" ? (r[k] as number) : null);
const yr = (r: Row, k: string) => (r && r[`${k}Year`] ? String(r[`${k}Year`]) : "");

interface Fact {
  label: string;
  hint?: string;
  from: "macro" | "wealth" | "living";
  key: string;
  show: (v: number) => string;
  /** which way is "more" for the side-by-side marker; null = no better or worse */
  yearKey?: string;
}

const FACTS: Fact[] = [
  { label: "Population", from: "macro", key: "population", show: (v) => exact(v) },
  { label: "Economy (GDP)", from: "macro", key: "gdp", show: (v) => exactUsd(v) },
  { label: "GDP per person", from: "macro", key: "perCapita", show: (v) => exactUsd(v) },
  { label: "Growth", hint: "real GDP, a year", from: "macro", key: "growth", show: (v) => pct(v, 2) },
  { label: "Inflation", hint: "consumer prices, a year", from: "macro", key: "inflation", show: (v) => pct(v, 2) },
  { label: "Unemployment", from: "macro", key: "unemployment", show: (v) => pct(v, 2) },
  { label: "Government debt", hint: "share of GDP", from: "macro", key: "debt", show: (v) => pct(v, 1) },
  { label: "Stock market value", hint: "listed domestic companies", from: "wealth", key: "equity", show: (v) => exactUsd(v) },
  { label: "Liquid money", hint: "currency and deposits", from: "wealth", key: "liquid", show: (v) => exactUsd(v), yearKey: "broadPct" },
  { label: "Reserves", hint: "including gold", from: "wealth", key: "reserves", show: (v) => exactUsd(v) },
  { label: "Price level", hint: "1.000 = the middle country", from: "living", key: "priceLevel", show: (v) => exact(v, 3) },
  { label: "Income per person", hint: "at local prices (PPP)", from: "living", key: "incomePpp", show: (v) => exactUsd(v) },
  { label: "Homicides", hint: "per 100,000 people a year", from: "living", key: "homicides", show: (v) => exact(v, 2) },
];

/**
 * One country, everything the desk holds on it, in one place. Add a second
 * country and every figure sits side by side.
 */
export default function Country() {
  const [params, setParams] = useSearchParams();
  const a = countryByIso.get(params.get("c") ?? "") ?? countryByIso.get(homeCountry())!;
  const b = countryByIso.get(params.get("vs") ?? "") ?? null;
  const macro = useFeed<CountryRow[]>("macro");
  const wealth = useFeed<WealthData>("wealth");
  const living = useFeed<CountryRow[]>("living");
  const news = useFeed<NewsData>("outlets", { country: a.iso2, name: a.name, pubs: "", place: "" }, !b);

  const rows = useMemo(() => {
    const find = (iso: string) => ({
      macro: macro.data?.data.find((r) => r.iso2 === iso) as Row,
      wealth: (wealth.data?.data.table as Row[] | undefined)?.find((r) => r?.iso2 === iso),
      living: living.data?.data.find((r) => r.iso2 === iso) as Row,
    });
    return { a: find(a.iso2), b: b ? find(b.iso2) : null };
  }, [macro.data, wealth.data, living.data, a.iso2, b]);

  const go = (next: Record<string, string>) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setParams(p, { replace: true });
  };
  const picker = (value: string, onChange: (v: string) => void, label: string, none?: string) => (
    <label className="country-pick">
      <span className="srf-sr">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {none && <option value="">{none}</option>}
        {COUNTRIES.map((c) => (
          <option key={c.iso2} value={c.iso2}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
  const about = (iso: string) => {
    const live = CHANNELS.filter((c) => c.iso2 === iso).length;
    return [`${OUTLETS[iso]?.length ?? 0} newsrooms on the desk`, live ? `${live} live channels` : null, INDEXES[iso] ? INDEXES[iso]!.name : null, CURRENCY[iso] ? `uses ${CURRENCY[iso]}` : null].filter(Boolean).join(" · ");
  };
  const loading = macro.isLoading || wealth.isLoading || living.isLoading;

  return (
    <>
      <Panel i={1}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <h2 className="flex items-center gap-3 font-display text-[30px] tracking-[-0.02em] text-foreground">
            <span className="text-[34px] leading-none">{flag(a.iso2)}</span> {a.name}
          </h2>
          <PinButton iso={a.iso2} />
          <ShareButton title={b ? `${a.name} and ${b.name}, side by side` : `${a.name}: the country file`} />
          <span className="ml-auto flex flex-wrap items-center gap-2 text-[13px] text-foreground/70">
            {picker(a.iso2, (v) => go({ c: v }), "country")}
            <span>beside</span>
            {picker(b?.iso2 ?? "", (v) => go({ vs: v }), "compare with", "no one")}
          </span>
        </div>
        <p className="srf-hint mt-2">{about(a.iso2)}{b ? ` — ${b.name}: ${about(b.iso2)}` : ""}</p>
      </Panel>

      <Panel i={2} pad={false} title="The figures" sub="Exact, each with the year it describes. World Bank.">
        {loading ? (
          <Skeleton rows={10} className="srf-pad" />
        ) : (
          <div className="srf-xscroll">
            <table className="facts">
              <thead>
                <tr>
                  <th scope="col">Measure</th>
                  <th scope="col">{flag(a.iso2)} {a.name}</th>
                  {b && <th scope="col">{flag(b.iso2)} {b.name}</th>}
                </tr>
              </thead>
              <tbody>
                {FACTS.map((f) => {
                  const cell = (set: (typeof rows)["a"] | null) => {
                    const v = num(set?.[f.from], f.key);
                    const y = yr(set?.[f.from], f.yearKey ?? f.key);
                    return v == null ? <span className="srf-dim">not reported</span> : <>{f.show(v)}{y && <span className="srf-dim"> · {y}</span>}</>;
                  };
                  return (
                    <tr key={f.label}>
                      <th scope="row">{f.label}{f.hint && <span className="srf-dim font-normal"> · {f.hint}</span>}</th>
                      <td>{cell(rows.a)}</td>
                      {b && <td>{cell(rows.b)}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className={b ? "grid gap-[18px] lg:grid-cols-2 items-start" : "grid gap-[18px]"}>
        {[a, ...(b ? [b] : [])].map((c, k) => (
          <div key={c.iso2} className="grid gap-[18px] min-w-0">
            {INDEXES[c.iso2] && <ChartPanel key={`i${c.iso2}`} i={3 + k} params={{ country: c.iso2, kind: "index" }} />}
            <ChartPanel key={`f${c.iso2}`} i={4 + k} params={{ country: c.iso2, kind: "fx" }} empty={`No public daily exchange rate is charted for ${c.name}.`} />
          </div>
        ))}
      </div>

      {!b && <Connected iso={a.iso2} name={a.name} />}

      {!b && (
        <Panel i={6} title={`${a.name}'s own press`} sub={<a className="side-more !ml-0" href={`/global/news?country=${a.iso2}`}>choose outlets, or narrow to a state or city →</a>}>
          <NewsList items={news.data?.data.items} loading={news.isLoading} error={news.error} onRetry={news.refetch} limit={10} lead />
        </Panel>
      )}
    </>
  );
}
