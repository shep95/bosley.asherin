import { homeCountry } from "../home";
import { useEffect, useMemo, useState } from "react";
import { Check, Languages, MapPin, Search, SlidersHorizontal, Star, X } from "lucide-react";
import { useFeed, type NewsData, type NewsItem } from "../api";
import { COUNTRIES, countryByIso, REGIONS, type Region } from "../catalog";
import { flag } from "../format";
import { LiveBadge, NewsList, Panel } from "../kit";
import { useSearchParams } from "../nav";
import { canTranslate, languageName, readerLanguage, useTranslated } from "../translate";
import { PinButton, usePins } from "../pins";
import type { PulseData } from "../Pulse";
import { ShareButton } from "../share";
import { OUTLETS, SUBDIVISIONS } from "../outlets";

interface OutletsData extends NewsData {
  outlets: { id: string; ok: boolean; count: number }[];
}

const STORE = "bosley:outlets:";

/** Who owns each newsroom, asked only when the reader opens it. */
function Owners({ iso, outlets }: { iso: string; outlets: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const feed = useFeed<{ owners: Record<string, string[]> }>("owners", { country: iso }, open);
  const known = feed.data?.data.owners ?? {};
  return (
    <details className="owners" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>who owns these newsrooms?</summary>
      {feed.isLoading ? (
        <p className="srf-hint">Asking the public record…</p>
      ) : feed.error ? (
        <p className="srf-hint">The public record is not answering right now.</p>
      ) : (
        <>
          <ul>
            {outlets.map((x) => (
              <li key={x.id}>
                <span>{x.name}</span>
                <span>{known[x.id]?.join(" · ") ?? "no owner on the public record"}</span>
              </li>
            ))}
          </ul>
          <p className="srf-hint">Source: Wikidata, matched by each outlet's own web address. A blank is a gap in the record, not a finding.</p>
        </>
      )}
    </details>
  );
}

/** Which outlets a reader follows, per country, remembered on this device only. */
function useChosen(iso: string) {
  const all = useMemo(() => (OUTLETS[iso] ?? []).map((x) => x.id), [iso]);
  const [chosen, setChosen] = useState<string[]>(all);
  useEffect(() => {
    try {
      const saved = (JSON.parse(localStorage.getItem(STORE + iso) ?? "null") as string[] | null)?.filter((id) => all.includes(id));
      setChosen(saved?.length ? saved : all);
    } catch {
      setChosen(all);
    }
  }, [iso, all]);
  const save = (next: string[]) => {
    setChosen(next);
    try {
      localStorage.setItem(STORE + iso, JSON.stringify(next));
    } catch {
      /* private mode */
    }
  };
  return { all, chosen, save };
}

/**
 * Every nation's own news, three simple steps: where, which outlets, and
 * (optionally) which state or city. Nothing to configure before the first
 * story appears; every choice is one tap and is remembered on this device.
 */
/** A news story, as against a list, a quiz, a deal, a review, a recipe or an opinion piece. */
export const isStory = (title: string) =>
  !/^\s*\d+\s+(?:things|ways|reasons|best|tips|of the|great|signs)\b|\b(?:quiz|horoscope|crossword|wordle|recipe|how to|what to watch|deals?\b|best .{0,30} (?:of|for) 20\d\d|review:|opinion:|op-ed|podcast|newsletter|sponsored|gift guide|\bwatch live\b)/i.test(title);

export default function WorldNews() {
  const [params, setParams] = useSearchParams();
  const iso = params.get("country") ?? homeCountry();
  const country = countryByIso.get(iso) ?? countryByIso.get(homeCountry())!;
  const [find, setFind] = useState("");
  const [region, setRegion] = useState<Region | "all">("all");
  const [place, setPlace] = useState(params.get("place") ?? "");
  const [typed, setTyped] = useState(place);
  const { all, chosen, save } = useChosen(country.iso2);
  const outlets = OUTLETS[country.iso2] ?? [];

  const feed = useFeed<OutletsData>("outlets", {
    country: country.iso2,
    name: country.name,
    pubs: chosen.length === all.length ? "" : chosen.join(","),
    place,
  });

  // the reader's own country first, then the pinned ones, then where the news is right now, then A to Z
  const { pins } = usePins();
  const pulse = useFeed<PulseData>("pulse");
  const home = homeCountry();
  const heat = useMemo(() => new Map((pulse.data?.data.countries ?? []).map((c) => [c.iso2, c.count])), [pulse.data]);
  const rank = (iso: string) => (iso === home ? 2e9 : pins.includes(iso) ? 1e9 - pins.indexOf(iso) : heat.get(iso) ?? 0);
  const list = useMemo(() => {
    const needle = find.trim().toLowerCase();
    return COUNTRIES.filter((c) => (region === "all" || c.region === region) && (!needle || c.name.toLowerCase().includes(needle))).sort((a, b) => rank(b.iso2) - rank(a.iso2) || a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find, region, pins, heat, home]);
  const quick = useMemo(() => [...new Set([home, ...pins, ...(pulse.data?.data.countries ?? []).slice(0, 6).map((c) => c.iso2)])].filter((x) => countryByIso.has(x)).slice(0, 10), [home, pins, pulse.data]);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const go = (next: Record<string, string>) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setParams(p, { replace: true });
  };
  const pickCountry = (code: string) => {
    setPlace("");
    setTyped("");
    go({ country: code, place: "" });
  };
  const applyPlace = (v: string) => {
    setPlace(v.trim());
    setTyped(v.trim());
    go({ place: v.trim() });
  };
  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    save(next.length ? next : all);
  };
  const health = new Map((feed.data?.data.outlets ?? []).map((x) => [x.id, x]));
  const suggestions = SUBDIVISIONS[country.iso2] ?? [];
  const raw: NewsItem[] | undefined = feed.data?.data.items;
  // headlines not in the reader's language can be translated by the reader's own browser
  const langOf = useMemo(() => new Map(outlets.filter((x) => x.lang).map((x) => [x.name, x.lang!])), [outlets]);
  const foreign = useMemo(() => (raw ?? []).slice(0, 30).filter((n) => langOf.has(n.source) && langOf.get(n.source) !== readerLanguage()).map((n) => ({ text: n.title, lang: langOf.get(n.source)! })), [raw, langOf]);
  const [translate, setTranslate] = useState(false);
  const tr = useTranslated(foreign, translate);
  const shown = useMemo(() => (translate && tr.map.size ? raw?.map((n) => (tr.map.has(n.title) ? { ...n, title: tr.map.get(n.title)!, original: n.title } : n)) : raw), [raw, translate, tr.map]);
  const [editOutlets, setEditOutlets] = useState(false);
  const [span, setSpan] = useState<"all" | "1h" | "6h" | "24h">("all");
  const [storiesOnly, setStoriesOnly] = useState(false);
  const items = useMemo(() => {
    const hours = span === "all" ? null : Number(span.replace("h", ""));
    return shown?.filter((n) => (hours == null || !n.published || Date.now() - Date.parse(n.published) <= hours * 3_600_000) && (!storiesOnly || isStory(n.title)));
  }, [shown, span, storiesOnly]);

  return (
    <div className="grid gap-[18px] lg:grid-cols-[300px_1fr] items-start">
      <Panel i={1} className="order-2 lg:order-none lg:sticky lg:top-36 lg:max-h-[calc(100vh-10rem)] flex flex-col">
        <p className="srf-flabel">1 · where?</p>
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
          {list.map((c) => {
            const n = OUTLETS[c.iso2]?.length ?? 0;
            return (
              <li key={c.iso2} className="cv-row-sm">
                <button
                  type="button"
                  onClick={() => pickCountry(c.iso2)}
                  aria-current={c.iso2 === country.iso2}
                  className={`w-full flex items-center gap-3 px-2 py-1.5 rounded-lg text-left text-[13.5px] transition-colors ${
                    c.iso2 === country.iso2 ? "bg-[rgb(206_205_195/0.16)] text-foreground" : "text-foreground/75 hover:bg-foreground/[0.06] hover:text-foreground"
                  }`}
                >
                  <span className="text-[17px] leading-none w-6 text-center">{flag(c.iso2)}</span>
                  <span className="truncate flex-1">{c.name}</span>
                  {(c.iso2 === home || pins.includes(c.iso2)) && <Star className="w-3 h-3 text-[var(--srf-accent)]" aria-label={c.iso2 === home ? "your country" : "pinned"} />}
                  {heat.get(c.iso2) ? <span className="text-[11px] font-mono text-foreground/55" title="headlines naming it right now">{heat.get(c.iso2)}</span> : null}
                  {n > 0 && (
                    <span className="text-[12px] font-mono text-[#CECDC3]" title={`${n} of its own newsrooms`}>
                      {n}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </Panel>

      <div className="order-1 lg:order-none flex flex-col gap-[18px] min-w-0">
        <Panel
          i={2}
          title={
            <span className="flex items-center gap-3 flex-wrap">
              <span className="text-[30px] leading-none">{flag(country.iso2)}</span>
              {country.name}
              <PinButton iso={country.iso2} />
              <ShareButton title={`${country.name}: news from its own newsrooms`} />
              {place && <span className="text-foreground/70 font-sans text-[15px] tracking-normal">· {place}</span>}
            </span>
          }
          sub={
            outlets.length
              ? `${chosen.length} of ${outlets.length} of its own newsrooms · straight from their feeds`
              : "Its own newsrooms aren't on the desk yet, so this is every outlet we read, filtered to stories that name it."
          }
          actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} />}
        >
          {/* on a phone: your countries a tap away, and the filters folded until asked for */}
          <div className="sm:hidden mb-3 grid gap-2">
            <div className="srf-chips srf-xscroll flex-nowrap" role="group" aria-label="your countries">
              {quick.map((iso) => (
                <button key={iso} type="button" className="srf-chip shrink-0" aria-pressed={iso === country.iso2} onClick={() => pickCountry(iso)}>{flag(iso)} {countryByIso.get(iso)!.name}</button>
              ))}
            </div>
            <button type="button" className="srf-chip justify-center" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
              <SlidersHorizontal /> {filtersOpen ? "hide filters" : `filters · ${chosen.length === all.length ? "all" : chosen.length} outlets${place ? ` · ${place}` : ""}${span !== "all" ? ` · last ${span}` : ""}`}
            </button>
          </div>
          <div className={filtersOpen ? "" : "max-sm:hidden"}>
          {outlets.length > 0 && !editOutlets && (
            <p className="mb-4 flex flex-wrap items-center gap-2 text-[13px] text-foreground/75">
              <span className="srf-flabel !mb-0">2 · outlets</span>
              <span>{chosen.length === outlets.length ? `all ${outlets.length}` : `${chosen.length} of ${outlets.length}`} ✓</span>
              <button type="button" className="srf-clear !text-[12.5px]" aria-expanded={false} onClick={() => setEditOutlets(true)}>edit</button>
            </p>
          )}
          {outlets.length > 0 && editOutlets && (
            <div className="mb-5">
              <p className="srf-flabel">
                2 · which outlets? <span className="normal-case tracking-normal text-foreground/60">tap to include or leave out · remembered on this device</span>{" "}
                <button type="button" className="srf-clear !text-[12px] normal-case tracking-normal" aria-expanded onClick={() => setEditOutlets(false)}>done</button>
              </p>
              {[
                { label: "well known", list: outlets.filter((x) => !x.indie) },
                { label: "lesser-known · independent and local", list: outlets.filter((x) => x.indie) },
              ]
                .filter((g) => g.list.length > 0)
                .map((g) => (
                  <div key={g.label} className="mb-2.5">
                    <p className="text-[12px] tracking-[0.04em] text-foreground/60 mb-1.5">{g.label}</p>
                    <div className="srf-chips">
                      {g.list.map((x) => {
                        const on = chosen.includes(x.id);
                        const h = health.get(x.id);
                        return (
                          <button
                            key={x.id}
                            type="button"
                            className="srf-chip"
                            aria-pressed={on}
                            onClick={() => toggle(x.id)}
                            title={h && !h.ok ? "not answering right now" : x.lang ? `in ${x.lang}` : undefined}
                          >
                            {on ? <Check /> : null}
                            {x.name}
                            {x.lang && <span className="srf-chip-n uppercase">{x.lang}</span>}
                            {h && on && <span className={`w-1.5 h-1.5 rounded-full ${h.ok ? "bg-[#879A39]" : "bg-[#D14D41]"}`} aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              <Owners iso={country.iso2} outlets={outlets} />
              <div className="flex flex-wrap gap-3 mt-1">
                {outlets.some((x) => x.indie) && outlets.some((x) => !x.indie) && (
                  <button type="button" className="srf-clear !text-[12.5px]" onClick={() => save(outlets.filter((x) => x.indie).map((x) => x.id))}>
                    only the lesser-known
                  </button>
                )}
                {chosen.length !== all.length && (
                  <button type="button" className="srf-clear !text-[12.5px]" onClick={() => save(all)}>
                    all of them
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="mb-3">
            <p className="srf-flabel">
              {outlets.length ? "3" : "2"} · narrow to a state or city <span className="normal-case tracking-normal text-foreground/60">(optional)</span>
            </p>
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                applyPlace(typed);
              }}
            >
              <label className="srf-search flex-1 min-w-[220px]">
                <MapPin />
                <span className="srf-sr">State, province or city</span>
                <input list="places" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="any state, province or city" />
                <datalist id="places">
                  {suggestions.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </label>
              <button type="submit" className="srf-chip">
                show
              </button>
              {place && (
                <button type="button" className="srf-chip" onClick={() => applyPlace("")}>
                  <X /> whole country
                </button>
              )}
            </form>
            {suggestions.length > 0 && !place && (
              <div className="srf-chips mt-2">
                {suggestions.slice(0, 10).map((s) => (
                  <button key={s} type="button" className="srf-chip !h-7 !text-[12px]" onClick={() => applyPlace(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {foreign.length > 0 && canTranslate() && (
            <p className="flex flex-wrap items-center gap-3 mb-2 text-[12.5px] text-foreground/70">
              <button type="button" className="pin-btn" aria-pressed={translate} onClick={() => setTranslate(!translate)}>
                <Languages /> {translate ? "show the originals" : `translate into ${languageName(tr.to)}`}
              </button>
              <span>
                {!translate
                  ? `${foreign.length} headlines here are in another language.`
                  : tr.state === "working"
                    ? "Translating on your device…"
                    : tr.state === "unavailable"
                      ? "Your browser has no translator for this language pair."
                      : "Translated by your browser, on your device, with each original beneath. Nothing was sent anywhere; each link opens the original."}
              </span>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <div className="srf-seg" role="group" aria-label="how recent">
              {(["all", "1h", "6h", "24h"] as const).map((w) => (
                <button key={w} type="button" aria-pressed={span === w} onClick={() => setSpan(w)}>{w === "all" ? "any time" : `last ${w}`}</button>
              ))}
            </div>
            <button type="button" className="srf-chip" aria-pressed={storiesOnly} onClick={() => setStoriesOnly(!storiesOnly)} title="Leaves out lists, quizzes, deals, reviews, recipes and opinion">
              {storiesOnly ? <Check /> : null} stories only
            </button>
            {items && raw && items.length < raw.length && <span className="text-[12px] text-foreground/55">{raw.length - items.length} left out</span>}
          </div>
          </div>
          <NewsList items={items} loading={feed.isLoading} error={feed.error} onRetry={feed.refetch} limit={30} lead />
          {items && items.length === 0 && place && (
            <p className="srf-hint">Nothing in the chosen outlets names {place} right now. Try the whole country, or more outlets.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
