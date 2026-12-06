import { possessive } from "../rank";
import { homeCountry } from "../home";
import { useMemo, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { useFeed, type NewsItem } from "../api";
import { COUNTRIES, countryByIso, REGIONS, type Region } from "../catalog";
import { ago, exact, flag } from "../format";
import { LiveBadge, Panel, Skeleton } from "../kit";
import { GLOBAL, INDEXES } from "../markets";
import { MoveChart, type ChartMove } from "../MoveChart";
import { useSearchParams } from "../nav";
import { PinButton } from "../pins";
import { ShareButton } from "../share";
import { SunBand } from "../SunBand";

interface MarkedMove extends ChartMove {
  stories: NewsItem[];
  note: string | null;
}
interface ChartData {
  name: string;
  venue: string;
  symbol: string | null;
  currency: string | null;
  last: number;
  lastAt: string | null;
  change: number | null;
  yearChange: number;
  session: { open: string; close: string } | null;
  timezone: string | null;
  source: string;
  delayed: boolean;
  bars: [string, number][];
  moves: MarkedMove[];
  rule: string;
  unit?: string;
  code?: string;
  note?: string;
}

const signedPct = (v: number | null | undefined, d = 2) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(d)}%`);
const dayLong = (t: string) => new Date(`${t}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const digitsFor = (v: number) => (Math.abs(v) >= 1000 ? 2 : Math.abs(v) >= 10 ? 3 : 4);

/** Is the exchange in its regular session right now, by the source's own session times? */
function sessionState(s: ChartData["session"]) {
  if (!s) return null;
  const now = Date.now();
  const open = Date.parse(s.open);
  const close = Date.parse(s.close);
  const at = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (now < open) return `opens ${at(open)} your time`;
  if (now < close) return `open now · closes ${at(close)} your time`;
  return `closed · last session ended ${at(close)} your time`;
}

interface RecordData {
  items: { text: string; url: string; source: string; day: string; why: string }[];
  source: string;
  page: string;
}

/** A day too old for the outlets' feeds: what the public record says happened. */
function DayRecord({ date, country }: { date: string; country: string }) {
  const feed = useFeed<RecordData>("dayrecord", { date, country });
  if (feed.isLoading) return <Skeleton rows={3} className="py-2" />;
  const d = feed.data?.data;
  if (!d || d.items.length === 0) {
    return (
      <p className="text-[13px] text-foreground/70 mt-2">
        The outlets' feeds no longer carry that day, and the public record lists nothing on markets or this country for it.
        {d?.page && (
          <>
            {" "}
            <a className="side-more !ml-0" href={d.page} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">see the whole day <ArrowUpRight className="inline w-3 h-3" /></a>
          </>
        )}
      </p>
    );
  }
  return (
    <>
      <p className="srf-flabel mt-3">On the record for that day</p>
      <ul className="grid gap-2.5">
        {d.items.map((s) => (
          <li key={s.url + s.text.slice(0, 24)}>
            <p className="text-[13.5px] leading-snug text-foreground/90">{s.text}</p>
            <p className="mt-1 flex items-center gap-3 text-[11.5px]">
              <span className="uppercase tracking-[0.14em] text-foreground/65">{s.source}</span>
              <span className="font-mono text-foreground/50">{s.day}</span>
              <span className="text-foreground/60">{s.why}</span>
              <a className="side-more" href={s.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">read more <ArrowUpRight className="inline w-3 h-3" /></a>
            </p>
          </li>
        ))}
      </ul>
      <p className="srf-hint mt-2">From {d.source}: the day itself and the evening before. Context, not proof of why the price moved.</p>
    </>
  );
}

/** One instrument: its year, its marked days, and what the press said on the day you pick. */
export function ChartPanel({ params, i, empty }: { params: Record<string, string>; i: number; empty?: string }) {
  const feed = useFeed<ChartData>("chart", params);
  const [picked, setPicked] = useState<string | null>(null);
  const d = feed.data?.data;
  const move = d?.moves.find((m) => m.t === picked) ?? null;

  if (feed.isLoading) return <Skeleton rows={9} className="srf-card srf-pad" />;
  if (feed.error || !d) {
    return (
      <Panel i={i}>
        <p className="text-[13.5px] text-foreground/75 py-4">{empty ?? "This chart isn't answering right now."} <span className="text-foreground/55">({feed.error instanceof Error ? feed.error.message : "no data"})</span></p>
      </Panel>
    );
  }
  const fmt = (v: number) => exact(v, digitsFor(d.last));
  const state = sessionState(d.session);
  return (
    <Panel
      i={i}
      title={d.name}
      sub={
        <>
          {d.venue}
          {d.currency && !d.code ? ` · in ${d.currency}` : ""}
          {d.unit ? ` · ${d.unit}` : ""}
          {state ? ` · ${state}` : ""}
        </>
      }
      actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} label={d.delayed ? "delayed" : "daily"} />}
    >
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 mb-3">
        <p className="font-display text-[34px] leading-none tracking-[-0.03em] text-foreground">{fmt(d.last)}</p>
        <p className={`move-pct ${d.change != null && d.change < 0 ? "down" : "up"}`}>{signedPct(d.change)} <span className="text-foreground/60 font-sans text-[12px]">on the previous close</span></p>
        <p className={`move-pct ${d.yearChange < 0 ? "down" : "up"}`}>{signedPct(d.yearChange, 1)} <span className="text-foreground/60 font-sans text-[12px]">over the year shown</span></p>
        {d.lastAt && <p className="text-[12px] text-foreground/60">as of {ago(d.lastAt)}</p>}
      </div>

      <MoveChart bars={d.bars} moves={d.moves} format={fmt} selected={picked} onSelect={setPicked} label={`${d.name}, one year of daily closes with ${d.moves.length} unusual days marked`} />

      <p className="srf-hint mt-2">
        {d.note ? `${d.note} ` : ""}
        {d.rule} ▲ jump · ▼ dump. Source: {d.source}.
      </p>

      <div className={move ? "lg:grid lg:grid-cols-2 lg:gap-5 items-start" : undefined}>
      {d.moves.length === 0 ? (
        <p className="text-[13px] text-foreground/70 mt-4">No day in the last year moved far enough from its usual range to be marked.</p>
      ) : (
        <div className="mt-4">
          <p className="srf-flabel">The marked days · pick one to see what happened</p>
          <ul className={`grid gap-1 ${move ? "" : "sm:grid-cols-2"}`}>
            {[...d.moves].reverse().map((m) => (
              <li key={m.t}>
                <button type="button" className="move-row" aria-expanded={picked === m.t} onClick={() => setPicked(picked === m.t ? null : m.t)}>
                  <span className={`move-pct ${m.pct < 0 ? "down" : "up"}`}>{m.pct < 0 ? "▼" : "▲"} {signedPct(m.pct)}</span>
                  <span className="text-[13px] text-foreground/85">{dayLong(m.t)}</span>
                  <span className="text-[11.5px] text-foreground/60">{exact(m.sigmas, 1)}× a normal day · {m.when}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {move && (
        <div className="side-pane mt-3 lg:mt-9 lg:sticky lg:top-44" role="region" aria-label={`what happened on ${dayLong(move.t)}`}>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#CECDC3] mb-2">
            {dayLong(move.t)} · {move.pct < 0 ? "dumped" : "jumped"} {signedPct(move.pct)} · {exact(move.sigmas, 1)}× a typical day
          </p>
          <p className="text-[13.5px] text-foreground/85">
            Closed at {fmt(move.close)} from {fmt(move.prev)}.{" "}
            {move.gap != null && move.session != null ? (
              <>
                {signedPct(move.gap)} came <strong className="font-medium text-foreground">at the open</strong> (before trading began) and {signedPct(move.session)}{" "}
                <strong className="font-medium text-foreground">during the session</strong>.
              </>
            ) : (
              "This source gives one rate a day, so the move can't be split between the open and the session."
            )}
          </p>
          {move.stories.length > 0 ? (
            <>
              <p className="srf-flabel mt-3">What its press was reporting</p>
              <ul className="grid gap-2.5">
                {move.stories.map((s) => (
                  <li key={s.url}>
                    <p className="text-[14px] leading-snug text-foreground/90">{s.title}</p>
                    <p className="mt-1 flex items-center gap-3 text-[11.5px]">
                      <span className="uppercase tracking-[0.14em] text-foreground/65">{s.source}</span>
                      <span className="font-mono text-foreground/50">{ago(s.published)}</span>
                      <a className="side-more" href={s.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">
                        read more <ArrowUpRight className="inline w-3 h-3" />
                      </a>
                    </p>
                  </li>
                ))}
              </ul>
              <p className="srf-hint mt-2">Stories from that day are context. They are not proof of why the price moved.</p>
            </>
          ) : move.note ? (
            <p className="text-[13px] text-foreground/70 mt-2">{move.note}</p>
          ) : (
            <DayRecord date={move.t} country={params.country ?? ""} />
          )}
        </div>
      )}
      </div>
    </Panel>
  );
}

/**
 * Charts for every country, straight from the nearest public source: its
 * stock index and its currency, a year each, with the days that jumped or
 * dumped marked and explained. Plus the benchmarks no country owns.
 */
export default function Charts() {
  const [params, setParams] = useSearchParams();
  const bench = params.get("b") ?? "";
  const iso = params.get("country") ?? homeCountry();
  const country = countryByIso.get(iso) ?? countryByIso.get(homeCountry())!;
  const [find, setFind] = useState("");
  const [region, setRegion] = useState<Region | "all">("all");

  const go = (next: Record<string, string>) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setParams(p, { replace: true });
  };
  const list = useMemo(() => {
    const needle = find.trim().toLowerCase();
    return COUNTRIES.filter((c) => (region === "all" || c.region === region) && (!needle || c.name.toLowerCase().includes(needle)));
  }, [find, region]);

  return (
    <>
      <Panel i={0} title="Follow the sun" sub="Which markets are open, which opens next, and how far each gapped at its latest open. Pick one to chart it.">
        <SunBand onPick={(c) => go({ country: c, b: "" })} />
      </Panel>

      <Panel i={1}>
        <p className="srf-flabel">World benchmarks</p>
        <div className="srf-chips">
          {Object.entries(GLOBAL).map(([id, g]) => (
            <button key={id} type="button" className="srf-chip" aria-pressed={bench === id} onClick={() => go({ b: bench === id ? "" : id })}>
              {g.name}
            </button>
          ))}
        </div>
      </Panel>

      {bench && GLOBAL[bench] ? (
        <ChartPanel key={bench} i={2} params={{ id: bench }} />
      ) : (
        <div className="grid gap-[18px] lg:grid-cols-[280px_1fr] items-start">
          <Panel i={2} className="order-2 lg:order-none lg:sticky lg:top-36 lg:max-h-[calc(100vh-10rem)] flex flex-col">
            <p className="srf-flabel">Country</p>
            <label className="srf-search w-full mb-3">
              <Search />
              <span className="srf-sr">Find a country</span>
              <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={`find one of ${COUNTRIES.length} countries`} />
            </label>
            <div className="srf-chips mb-3">
              {(["all", ...REGIONS] as const).map((r) => (
                <button key={r} type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={region === r} onClick={() => setRegion(r)}>
                  {r === "all" ? "All" : r}
                </button>
              ))}
            </div>
            <ul className="overflow-y-auto -mx-2 pr-1 min-h-0 flex-1 max-h-[42vh] lg:max-h-none">
              {list.map((c) => (
                <li key={c.iso2}>
                  <button
                    type="button"
                    onClick={() => go({ country: c.iso2 })}
                    aria-current={c.iso2 === country.iso2}
                    className={`w-full flex items-center gap-3 px-2 py-1.5 rounded-lg text-left text-[13.5px] transition-colors ${
                      c.iso2 === country.iso2 ? "bg-[rgb(206_205_195/0.16)] text-foreground" : "text-foreground/75 hover:bg-foreground/[0.06] hover:text-foreground"
                    }`}
                  >
                    <span className="text-[17px] leading-none w-6 text-center">{flag(c.iso2)}</span>
                    <span className="truncate flex-1">{c.name}</span>
                    {INDEXES[c.iso2] && <span className="text-[10.5px] font-mono text-[#CECDC3]" title="has a stock index chart">index</span>}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>

          <div className="order-1 lg:order-none flex flex-col gap-[18px] min-w-0">
            <h2 className="flex items-center gap-3 font-display text-[26px] tracking-[-0.02em] text-foreground">
              <span className="text-[30px] leading-none">{flag(country.iso2)}</span> {country.name} <PinButton iso={country.iso2} /> <ShareButton title={`${country.name}: markets, marked`} />
            </h2>
            {INDEXES[country.iso2] ? (
              <ChartPanel key={`i${country.iso2}`} i={3} params={{ country: country.iso2, kind: "index" }} />
            ) : (
              <Panel i={3}>
                <p className="text-[13.5px] text-foreground/75">
                  {country.name} has no stock index with a public, keyless daily record that the desk can read. Its currency is charted below.
                </p>
              </Panel>
            )}
            <ChartPanel key={`f${country.iso2}`} i={4} params={{ country: country.iso2, kind: "fx" }} empty={`No public daily exchange rate is published for ${possessive(country.name)} currency.`} />
          </div>
        </div>
      )}
    </>
  );
}
