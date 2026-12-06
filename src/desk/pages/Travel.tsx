import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { useFeed, type FxData } from "../api";
import { COUNTRIES, countryByIso } from "../catalog";
import { exact, flag } from "../format";
import { homeCountry } from "../home";
import { Kpi, LiveBadge, Panel, Skeleton, Unavailable } from "../kit";
import { useSearchParams } from "../nav";
import { ShareButton } from "../share";

interface Airport { code: string; name: string; iso2: string }
interface Fare { to: string; code: string; country: string; iso2: string | null; date: string; price: number; currency: string; flight: string | null; url: string }
interface Coach { to: string; id: string; iso2: string; minutes: number | null; min: number; usual: number | null; max: number | null; currency: string; by: string[]; url: string }
interface Cruise { line: string; title: string; from: string; region: string | null; nights: number | null; ship: string | null; price: number; currency: string; sails: string | null; url: string }
interface City { id: string; name: string; iso2: string }

const money = (v: number, currency: string) => {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, minimumFractionDigits: 2 }).format(v);
  } catch {
    return `${v.toFixed(2)} ${currency}`;
  }
};
const nameOf = (iso: string | null) => (iso ? countryByIso.get(iso)?.name ?? iso : "");
const dayOf = (d: string) => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const hours = (m: number | null) => (m == null ? "" : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`);
const EXT = { target: "_blank", rel: "noopener noreferrer nofollow", referrerPolicy: "no-referrer" } as const;

const MODES = [
  { id: "all", label: "Everything" },
  { id: "flights", label: "Flights" },
  { id: "coaches", label: "Coaches" },
  { id: "cruises", label: "Cruises" },
] as const;
type Mode = (typeof MODES)[number]["id"];

function Row({ href, lead, title, sub, price, foot }: { href: string; lead: string; title: string; sub: string; price: string; foot?: string }) {
  return (
    <li>
      <a className="fare-row" href={href} {...EXT}>
        <span className="vote-flag" aria-hidden="true">{lead}</span>
        <span className="min-w-0">
          <span className="block text-[14px] text-foreground truncate">{title}</span>
          <span className="block text-[12.5px] text-foreground/70 truncate">{sub}</span>
        </span>
        <span className="text-right">
          <span className="block font-mono text-[14.5px] text-[#CECDC3] whitespace-nowrap">{price}</span>
          {foot && <span className="block text-[11.5px] text-foreground/60 whitespace-nowrap">{foot}</span>}
        </span>
        <ArrowUpRight className="w-3.5 h-3.5 text-foreground/40" />
      </a>
    </li>
  );
}

/* ---------------------------------------------------------------- flights */

function Flights({ from, setFrom }: { from: string; setFrom: (v: string) => void }) {
  const ports = useFeed<{ airports: Airport[] }>("travel", { kind: "airports" });
  const list = ports.data?.data.airports ?? [];
  const home = useMemo(homeCountry, []);
  // start from the reader's own country when the airline flies there; otherwise
  // from its busiest base, so the page opens on real fares, never on an empty panel
  const homePort = list.find((a) => a.iso2 === home)?.code;
  const start = from || homePort || list.find((a) => a.code === "STN")?.code || list[0]?.code || "";
  const fellBack = !from && !homePort && !!start;
  const feed = useFeed<{ fares: Fare[]; window: string[]; source: string }>("travel", { kind: "flights", from: start }, !!start);
  const [find, setFind] = useState("");
  const fares = (feed.data?.data.fares ?? []).filter((f) => !find.trim() || `${f.to} ${f.country}`.toLowerCase().includes(find.trim().toLowerCase()));
  const here = list.find((a) => a.code === start);
  const country = here?.iso2 ?? home;
  const lines = useFeed<{ airlines: { name: string; iata: string; url: string }[] }>("travel", { kind: "airlines", country }, countryByIso.has(country));
  const [land, setLand] = useState(country);
  useEffect(() => setLand(country), [country]);
  const other = useFeed<{ airlines: { name: string; iata: string; url: string }[] }>("travel", { kind: "airlines", country: land }, land !== country && countryByIso.has(land));
  const carriers = (land === country ? lines : other).data?.data.airlines;

  return (
    <div className="grid gap-[18px] lg:grid-cols-[1.25fr_1fr] items-start">
      <Panel
        i={5}
        title={here ? <>From {here.name} <span aria-hidden="true">{flag(here.iso2)}</span></> : "Pick an airport"}
        sub="The cheapest seat to each place, over the next thirty days. One way, one adult, as the airline quotes it now."
        actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} label="fares" />}
      >
        <div className="srf-filters-top mb-3">
          <label className="srf-field country-pick min-w-[200px]">
            <span className="srf-flabel">Flying from</span>
            <select value={start} onChange={(e) => setFrom(e.target.value)}>
              {!start && <option value="">choose an airport</option>}
              {list.map((a) => (
                <option key={a.code} value={a.code}>{a.name} ({a.code}) · {nameOf(a.iso2)}</option>
              ))}
            </select>
          </label>
          <label className="srf-search min-w-[200px] flex-1">
            <Search />
            <span className="srf-sr">Find a destination</span>
            <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="a city or country" />
          </label>
        </div>
        {fellBack && (
          <p className="text-[12.5px] text-foreground/60 mb-3">
            Ryanair does not fly from {nameOf(home) || "your country"}, so this opens on {here?.name ?? "its busiest base"}. Choose any airport above, or see every airline of a country on the right.
          </p>
        )}
        {ports.isLoading || (start && feed.isLoading) ? (
          <Skeleton rows={10} />
        ) : ports.error ? (
          <Unavailable error={ports.error} onRetry={ports.refetch} />
        ) : !start ? (
          <p className="text-[13.5px] text-foreground/70 py-6">Ryanair does not fly from {nameOf(home) || "your country"}. Choose any airport above, or see every airline of a country on the right.</p>
        ) : feed.error ? (
          <Unavailable error={feed.error} onRetry={feed.refetch} />
        ) : fares.length ? (
          <ul className="grid gap-1">
            {fares.slice(0, 80).map((f) => (
              <Row key={f.code} href={f.url} lead={flag(f.iso2)} title={`${f.to} (${f.code})`} sub={`${f.country} · ${dayOf(f.date)}${f.flight ? ` · ${f.flight}` : ""}`} price={money(f.price, f.currency)} foot="one way" />
            ))}
          </ul>
        ) : (
          <p className="text-[13.5px] text-foreground/70 py-6">No fare matches.</p>
        )}
        <p className="srf-hint mt-4">Source: Ryanair's own fare finder, asked every fifteen minutes. It covers Europe, North Africa and the Near East. Each row opens the airline's booking page; the final price is the airline's.</p>
      </Panel>

      <Panel i={6} title="Every airline of a country" sub="For everywhere else: the carriers themselves, each on its own site.">
        <label className="srf-field country-pick mb-3">
          <span className="srf-flabel">Country</span>
          <select value={land} onChange={(e) => setLand(e.target.value)}>
            {COUNTRIES.map((c) => (
              <option key={c.iso2} value={c.iso2}>{c.name}</option>
            ))}
          </select>
        </label>
        {!carriers ? (
          (land === country ? lines : other).error ? <Unavailable error={(land === country ? lines : other).error} onRetry={(land === country ? lines : other).refetch} /> : <Skeleton rows={6} />
        ) : carriers.length ? (
          <ul className="grid gap-1">
            {carriers.map((a) => (
              <Row key={a.name} href={a.url} lead={flag(land)} title={a.name} sub={new URL(a.url).hostname.replace(/^www\./, "")} price={a.iata} foot="IATA code" />
            ))}
          </ul>
        ) : (
          <p className="text-[13.5px] text-foreground/70 py-4">No airline with a website is on the public record for {nameOf(land)}.</p>
        )}
        <p className="srf-hint mt-4">Source: Wikidata. Names and websites only: these airlines do not publish their fares openly, and the record can lag, so an airline listed here may have stopped flying.</p>
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------- everything */

/**
 * One search across every way to go: name a city to leave from (and, if you
 * like, where to), and every flight and coach fare from it comes back as one
 * list, cheapest first. Prices are compared in US dollars at the ECB's rate;
 * each row shows the operator's own price and opens its own booking page.
 */
function Everything() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [asked, setAsked] = useState("London");
  const ports = useFeed<{ airports: Airport[] }>("travel", { kind: "airports" });
  const fx = useFeed<FxData>("fx");
  const needle = asked.trim().toLowerCase();
  const airport = (ports.data?.data.airports ?? []).find((a) => a.name.toLowerCase().includes(needle) || a.code.toLowerCase() === needle);
  const cities = useFeed<{ cities: City[] }>("travel", { kind: "cities", q: needle }, needle.length >= 2);
  const city = cities.data?.data.cities[0];
  const flights = useFeed<{ fares: Fare[] }>("travel", { kind: "flights", from: airport?.code ?? "" }, !!airport);
  const coaches = useFeed<{ routes: Coach[] }>("travel", { kind: "coaches", from: city?.id ?? "" }, !!city);
  const usd = (v: number, c: string) => (c === "USD" ? v : fx.data?.data.rates[c] ? v / fx.data.data.rates[c]! : null);
  const want = to.trim().toLowerCase();
  const rows = useMemo(() => {
    const all = [
      ...(flights.data?.data.fares ?? []).map((f) => ({ mode: "flight", key: `f${f.code}`, to: f.to, iso2: f.iso2, price: f.price, currency: f.currency, url: f.url, sub: `${f.country} · ${dayOf(f.date)} · one way` })),
      ...(coaches.data?.data.routes ?? []).map((r) => ({ mode: r.by.includes("flixtrain") ? "coach/train" : "coach", key: `c${r.id}`, to: r.to, iso2: r.iso2, price: r.min, currency: r.currency, url: r.url, sub: `${nameOf(r.iso2)}${r.minutes ? ` · ${hours(r.minutes)}` : ""} · lowest published` })),
    ];
    return all
      .filter((r) => !want || `${r.to} ${nameOf(r.iso2)}`.toLowerCase().includes(want))
      .map((r) => ({ ...r, usd: usd(r.price, r.currency) }))
      .sort((a, b) => (a.usd ?? Infinity) - (b.usd ?? Infinity));
  }, [flights.data, coaches.data, want, fx.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const loading = (airport && flights.isLoading) || (city && coaches.isLoading) || cities.isLoading;
  return (
    <Panel i={5} title={<>From {asked || "anywhere"}{want ? <> to {to}</> : null}, <em className="italic">every way</em></>} sub="Flights and coaches in one list, cheapest first. Compared in US dollars; each row shows and opens the operator's own price.">
      <form className="srf-filters-top mb-4" onSubmit={(e) => { e.preventDefault(); setAsked(from.trim() || asked); }}>
        <label className="srf-search min-w-[200px] flex-1">
          <Search />
          <span className="srf-sr">Leave from</span>
          <input type="search" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="leave from a city or airport (e.g. Berlin, STN)" />
        </label>
        <label className="srf-search min-w-[200px] flex-1">
          <Search />
          <span className="srf-sr">Going to (optional)</span>
          <input type="search" value={to} onChange={(e) => setTo(e.target.value)} placeholder="going to (optional)" />
        </label>
        <button type="submit" className="srf-chip">search</button>
      </form>
      <p className="text-[12.5px] text-foreground/65 mb-3">
        {airport ? <>Flights from {airport.name} ({airport.code})</> : <>No Ryanair airport matches “{asked}”</>} · {city ? <>coaches from {city.name}</> : <>no coach city matches</>}
      </p>
      {loading ? (
        <Skeleton rows={10} />
      ) : rows.length ? (
        <ul className="grid gap-1">
          {rows.slice(0, 80).map((r) => (
            <Row key={r.key} href={r.url} lead={flag(r.iso2 ?? "")} title={r.to} sub={`${r.mode} · ${r.sub}`} price={money(r.price, r.currency)} foot={r.usd != null && r.currency !== "USD" ? `≈ $${r.usd.toFixed(0)}` : undefined} />
          ))}
        </ul>
      ) : (
        <p className="text-[13.5px] text-foreground/70 py-6">Nothing priced from here{want ? ` to “${to}”` : ""}. Try a bigger city nearby, or an airport code.</p>
      )}
      <p className="srf-hint mt-4">Sources: Ryanair's fare finder and FlixBus's route data, each asked at most every fifteen minutes; currencies at the European Central Bank's reference rate. The final price is always the operator's.</p>
    </Panel>
  );
}

/* ---------------------------------------------------------------- coaches */

const STARTS = ["Berlin", "Paris", "London", "Istanbul", "New York", "Toronto", "Mexico City", "São Paulo", "Santiago", "Delhi"];

function Coaches({ city, setCity }: { city: string; setCity: (id: string, name: string) => void }) {
  const [q, setQ] = useState("");
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setAsked(q.trim()), 350);
    return () => window.clearTimeout(t);
  }, [q]);
  const found = useFeed<{ cities: City[] }>("travel", { kind: "cities", q: asked }, asked.length >= 2);
  const [name, setName] = useState("");
  const [want, setWant] = useState("");
  // a starting point picked by name: take the operator's first match
  useEffect(() => {
    if (!want || asked.toLowerCase() !== want.toLowerCase()) return;
    const first = found.data?.data.cities[0];
    if (first) {
      setCity(first.id, first.name);
      setName(first.name);
      setWant("");
      setQ("");
    }
  }, [want, asked, found.data, setCity]);
  const feed = useFeed<{ routes: Coach[]; source: string }>("travel", { kind: "coaches", from: city }, !!city);
  const routes = feed.data?.data.routes ?? [];
  const pick = (c: City) => {
    setCity(c.id, c.name);
    setName(c.name);
    setQ("");
  };
  return (
    <Panel
      i={5}
      title={city ? <>Coaches from {name || "this city"}</> : "Coaches, city to city"}
      sub="Everywhere a coach goes from a city, with the lowest, usual and highest fare the operator publishes for the route."
      actions={city ? <LiveBadge at={feed.data?.at} fetching={feed.isFetching} label="fares" /> : undefined}
    >
      <div className="srf-filters-top mb-2">
        <label className="srf-search min-w-[240px] flex-1">
          <Search />
          <span className="srf-sr">Find a city to leave from</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="leave from any city" />
        </label>
      </div>
      {asked.length >= 2 && q && (found.data?.data.cities.length ?? 0) > 0 && !want && (
        <div className="srf-chips mb-3">
          {found.data!.data.cities.map((c) => (
            <button key={c.id} type="button" className="srf-chip !h-7 !text-[12px]" onClick={() => pick(c)}>
              <span aria-hidden="true">{flag(c.iso2)}</span> {c.name}
            </button>
          ))}
        </div>
      )}
      <div className="srf-chips mb-4">
        {STARTS.map((s) => (
          <button key={s} type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={name.startsWith(s)} onClick={() => { setWant(s); setQ(s); }}>
            {s}
          </button>
        ))}
      </div>
      {!city ? (
        <p className="text-[13.5px] text-foreground/70 py-6">Type a city, or pick a starting point.</p>
      ) : feed.isLoading ? (
        <Skeleton rows={10} />
      ) : feed.error ? (
        <Unavailable error={feed.error} onRetry={feed.refetch} />
      ) : routes.length ? (
        <ul className="grid gap-1 lg:grid-cols-2 lg:gap-x-6">
          {routes.slice(0, 100).map((r) => (
            <Row key={r.id} href={r.url} lead={flag(r.iso2)} title={r.to} sub={`${nameOf(r.iso2)}${r.minutes ? ` · from ${hours(r.minutes)}` : ""}${r.by.includes("flixtrain") ? " · train too" : ""}`} price={`from ${money(r.min, r.currency)}`} foot={r.usual ? `usually ${money(r.usual, r.currency)}` : undefined} />
          ))}
        </ul>
      ) : (
        <p className="text-[13.5px] text-foreground/70 py-6">The operator lists no priced route from here.</p>
      )}
      <p className="srf-hint mt-4">Source: FlixBus's own route data (FlixBus, FlixTrain and Greyhound; Europe, the Americas, Türkiye and India). These are scheduled coaches. Private charter hire is quoted case by case by each operator and has no public price list.</p>
    </Panel>
  );
}

/* ---------------------------------------------------------------- cruises */

function Cruises() {
  const feed = useFeed<{ sailings: Cruise[]; lines: string[]; source: string }>("travel", { kind: "cruises" });
  const [region, setRegion] = useState("all");
  const [find, setFind] = useState("");
  const all = feed.data?.data.sailings ?? [];
  const regions = useMemo(() => [...new Set(all.map((s) => s.region).filter((r): r is string => !!r))].sort(), [all]);
  const shown = all.filter((s) => (region === "all" || s.region === region) && (!find.trim() || `${s.title} ${s.from} ${s.ship ?? ""}`.toLowerCase().includes(find.trim().toLowerCase())));
  if (feed.isLoading) return <Skeleton rows={12} className="srf-card srf-pad" />;
  if (feed.error || !all.length) return <Panel><Unavailable error={feed.error} onRetry={feed.refetch} /></Panel>;
  return (
    <Panel i={5} title="Sailings on sale now" sub="Cheapest first. Lead-in fare per person, two sharing a cabin." actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} label="fares" />}>
      <div className="srf-filters-top mb-2">
        <label className="srf-search min-w-[240px] flex-1">
          <Search />
          <span className="srf-sr">Find a port, place or ship</span>
          <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="a port, a place, a ship" />
        </label>
      </div>
      <div className="srf-chips mb-4">
        <button type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={region === "all"} onClick={() => setRegion("all")}>Everywhere</button>
        {regions.map((r) => (
          <button key={r} type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={region === r} onClick={() => setRegion(region === r ? "all" : r)}>{r}</button>
        ))}
      </div>
      {shown.length ? (
        <ul className="grid gap-1 lg:grid-cols-2 lg:gap-x-6">
          {shown.slice(0, 80).map((s) => (
            <Row key={`${s.line}${s.title}${s.ship}`} href={s.url} lead="⚓" title={s.title} sub={`${s.line}${s.ship ? ` · ${s.ship}` : ""}${s.from ? ` · from ${s.from}` : ""}${s.sails ? ` · sails ${dayOf(s.sails)} ${s.sails.slice(0, 4)}` : ""}`} price={`from ${money(s.price, s.currency)}`} foot={s.nights ? `${s.nights} ${s.line === "Norwegian" ? "days" : "nights"}` : undefined} />
          ))}
        </ul>
      ) : (
        <p className="text-[13.5px] text-foreground/70 py-6">No sailing matches.</p>
      )}
      <p className="srf-hint mt-4">Source: {feed.data?.data.source}. Other cruise lines do not publish fares openly. Each row opens the line's own site; the final price is the line's.</p>
    </Panel>
  );
}

/**
 * Travel, straight from the operators: what a seat, a coach or a cabin costs
 * right now, as the carrier itself quotes it, with a link to book with them.
 */
export default function Travel() {
  const [params, setParams] = useSearchParams();
  const mode = (MODES.find((m) => m.id === params.get("by"))?.id ?? "all") as Mode;
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) v ? next.set(k, v) : next.delete(k);
    setParams(next, { replace: true });
  };
  const cruises = useFeed<{ sailings: Cruise[] }>("travel", { kind: "cruises" });
  const ports = useFeed<{ airports: Airport[] }>("travel", { kind: "airports" });
  const cheapest = cruises.data?.data.sailings[0];
  return (
    <>
      <section className="srf-kpis" aria-label="headline">
        <Kpi i={1} label="Airports with live fares" value={ports.data ? exact(ports.data.data.airports.length) : "—"} foot={ports.data ? `in ${new Set(ports.data.data.airports.map((a) => a.iso2)).size} countries` : "asking the airline"} />
        <Kpi i={2} label="Coach network" value="40+" foot="countries with published fares" />
        <Kpi i={3} label="Sailings on sale" value={cruises.data ? exact(cruises.data.data.sailings.length) : "—"} foot="from two cruise lines" />
        <Kpi i={4} label="Cheapest sailing" value={cheapest ? money(cheapest.price, cheapest.currency) : "—"} foot={cheapest ? `${cheapest.title}`.slice(0, 44) : "asking the lines"} />
      </section>
      <Panel i={5}>
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <div className="srf-seg" role="group" aria-label="how to travel">
            {MODES.map((m) => (
              <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => set({ by: m.id === "all" ? "" : m.id })}>{m.label}</button>
            ))}
          </div>
          <ShareButton title="Travel fares, straight from the operators" />
        </div>
      </Panel>
      {mode === "all" && <Everything />}
      {mode === "flights" && <Flights from={(params.get("from") ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3)} setFrom={(v) => set({ from: v })} />}
      {mode === "coaches" && <Coaches city={/^[0-9a-f-]{36}$/.test(params.get("city") ?? "") ? params.get("city")! : ""} setCity={(id) => set({ city: id })} />}
      {mode === "cruises" && <Cruises />}
    </>
  );
}
