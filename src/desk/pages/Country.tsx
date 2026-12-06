import { homeCountry } from "../home";
import { useMemo } from "react";
import { possessive, standing } from "../rank";
import { useFeed, type CountryRow, type NewsData, type WealthData } from "../api";
import { COUNTRIES, countryByIso } from "../catalog";
import { CURRENCY } from "../currencies";
import { compact, compactUsd, exact, exactUsd, flag, pct } from "../format";
import { Aged, NewsList, Panel, Skeleton } from "../kit";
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
  // up to three more countries beside the first: ?vs=JP,DE,BR
  const vs = (params.get("vs") ?? "").split(",").map((x) => countryByIso.get(x.trim().toUpperCase())).filter((c): c is NonNullable<typeof c> => !!c && c.iso2 !== a.iso2).slice(0, 3);
  const b = vs[0] ?? null;
  const macro = useFeed<CountryRow[]>("macro");
  const wealth = useFeed<WealthData>("wealth");
  const living = useFeed<CountryRow[]>("living");

  const rows = useMemo(() => {
    const find = (iso: string) => ({
      macro: macro.data?.data.find((r) => r.iso2 === iso) as Row,
      wealth: (wealth.data?.data.table as Row[] | undefined)?.find((r) => r?.iso2 === iso),
      living: living.data?.data.find((r) => r.iso2 === iso) as Row,
    });
    return { a: find(a.iso2), b: b ? find(b.iso2) : null, vs: vs.map((c) => find(c.iso2)) };
  }, [macro.data, wealth.data, living.data, a.iso2, vs.map((c) => c.iso2).join()]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const tab = (["economy", "markets", "press", "government"] as const).find((t) => t === params.get("tab")) ?? "economy";
  // six numbers that say what kind of place this is, each with its rank and the world's middle
  const HEAD: { label: string; key: string; show: (v: number) => string; low?: boolean }[] = [
    { label: "Economy", key: "gdp", show: (v) => compactUsd(v) },
    { label: "Per person", key: "perCapita", show: (v) => compactUsd(v) },
    { label: "Growth", key: "growth", show: (v) => pct(v, 1) },
    { label: "Inflation", key: "inflation", show: (v) => pct(v, 1), low: true },
    { label: "Unemployment", key: "unemployment", show: (v) => pct(v, 1), low: true },
    { label: "People", key: "population", show: (v) => compact(v) },
  ];
  const macroRows = (macro.data?.data ?? []) as unknown as Row[];

  return (
    <>
      <Panel i={1}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <h2 className="flex items-center gap-3 font-display text-[30px] tracking-[-0.02em] text-foreground">
            <span className="text-[34px] leading-none">{flag(a.iso2)}</span> {a.name}
          </h2>
          <PinButton iso={a.iso2} />
          <ShareButton title={vs.length ? `${[a, ...vs].map((c) => c.name).join(", ")}, side by side` : `${a.name}: the country file`} />
          <span className="ml-auto flex flex-wrap items-center gap-2 text-[13px] text-foreground/70">
            {picker(a.iso2, (v) => go({ c: v }), "country")}
            <span>beside</span>
            {[0, 1, 2].slice(0, Math.min(3, vs.length + 1)).map((k) => (
              <span key={k}>{picker(vs[k]?.iso2 ?? "", (v) => go({ vs: [...vs.slice(0, k).map((c) => c.iso2), v, ...vs.slice(k + 1).map((c) => c.iso2)].filter(Boolean).join(",") }), `compare with, ${k + 1}`, k === 0 ? "no one" : "no more")}</span>
            ))}
          </span>
        </div>
        <p className="srf-hint mt-2">{about(a.iso2)}{vs.map((c) => ` — ${c.name}: ${about(c.iso2)}`).join("")}</p>
      </Panel>

      {!b && (
        <section className="srf-kpis six" aria-label={`${a.name} at a glance`}>
          {HEAD.map((h, k) => {
            const v = num(rows.a.macro, h.key);
            const st = standing(macroRows, (r) => num(r, h.key), (r) => r?.iso2 === a.iso2);
            return (
              <div key={h.key} className="srf-kpi srf-reveal" style={{ "--i": k } as React.CSSProperties}>
                <span className="srf-kpi-label">{h.label}</span>
                <span className="srf-kpi-value">{v == null ? "—" : h.show(v)}</span>
                <span className="srf-kpi-foot">
                  {st ? <>#{st.rank} of {st.of} · world middle {h.show(st.median)}</> : loading ? "reading the World Bank…" : "not reported"}
                  {yr(rows.a.macro, h.key) && <span className="srf-dim"> · {yr(rows.a.macro, h.key)}</span>}
                </span>
              </div>
            );
          })}
        </section>
      )}

      <nav className="srf-seg" aria-label="parts of the file" role="tablist">
        {(["economy", "markets", "press", "government"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} aria-pressed={tab === t} onClick={() => go({ tab: t === "economy" ? "" : t })}>
            {t[0]!.toUpperCase() + t.slice(1)}
          </button>
        ))}
      </nav>

      {tab === "economy" && <Panel i={2} pad={false} title="The figures" sub="Exact, each with the year it describes. World Bank.">
        {loading ? (
          <Skeleton rows={10} className="srf-pad" />
        ) : (
          <div className="srf-xscroll">
            <table className="facts">
              <thead>
                <tr>
                  <th scope="col">Measure</th>
                  <th scope="col">{flag(a.iso2)} {a.name}</th>
                  {vs.map((c) => <th key={c.iso2} scope="col">{flag(c.iso2)} {c.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {FACTS.map((f) => {
                  const cell = (set: (typeof rows)["a"] | null) => {
                    const v = num(set?.[f.from], f.key);
                    const y = yr(set?.[f.from], f.yearKey ?? f.key);
                    return v == null ? <span className="srf-dim">not reported</span> : <Aged year={y}>{f.show(v)}</Aged>;
                  };
                  return (
                    <tr key={f.label}>
                      <th scope="row">{f.label}{f.hint && <span className="srf-dim font-normal"> · {f.hint}</span>}</th>
                      <td>{cell(rows.a)}</td>
                      {rows.vs.map((r, k) => <td key={vs[k]!.iso2}>{cell(r)}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>}

      {tab === "markets" && <div className={vs.length ? "grid gap-[18px] lg:grid-cols-2 items-start" : "grid gap-[18px]"}>
        {[a, ...vs].map((c, k) => (
          <div key={c.iso2} className="grid gap-[18px] min-w-0">
            {INDEXES[c.iso2] && <ChartPanel key={`i${c.iso2}`} i={3 + k} params={{ country: c.iso2, kind: "index" }} />}
            <ChartPanel key={`f${c.iso2}`} i={4 + k} params={{ country: c.iso2, kind: "fx" }} empty={`No public daily exchange rate is charted for ${c.name}.`} />
          </div>
        ))}
      </div>}

      {tab === "government" && <Connected iso={a.iso2} name={a.name} />}
      {tab === "government" && vs.map((c) => <Connected key={c.iso2} iso={c.iso2} name={c.name} />)}

      {tab === "press" && [a, ...vs].map((c) => <Press key={c.iso2} iso={c.iso2} name={c.name} />)}
    </>
  );
}

function Press({ iso, name }: { iso: string; name: string }) {
  const news = useFeed<NewsData>("outlets", { country: iso, name, pubs: "", place: "" });
  return (
        <Panel i={6} title={`${possessive(name)} own press`} sub={<a className="side-more !ml-0" href={`/global/news?country=${iso}`}>choose outlets, or narrow to a state or city →</a>}>
          <NewsList items={news.data?.data.items} loading={news.isLoading} error={news.error} onRetry={news.refetch} limit={10} lead />
        </Panel>
  );
}
