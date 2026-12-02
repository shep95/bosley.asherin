import { useMemo, useState } from "react";
import { useSearchParams } from "../nav";
import { Search } from "lucide-react";
import { useFeed, type NewsData } from "../api";
import { COUNTRIES, REGIONS, countryByIso, gdeltCountry, type Region } from "../catalog";
import { flag } from "../format";
import { LiveBadge, NewsList, Panel } from "../kit";

const LENSES = [
  { id: "all", label: "Top stories", q: "" },
  { id: "politics", label: "Politics", q: "government OR election OR parliament OR president OR minister" },
  { id: "economy", label: "Economy", q: "economy OR inflation OR budget OR trade" },
  { id: "business", label: "Business", q: "company OR business OR investment OR startup" },
  { id: "tech", label: "Technology", q: "technology OR AI OR digital" },
  { id: "science", label: "Science", q: "research OR science OR university" },
  { id: "security", label: "Security", q: "military OR defence OR conflict OR security" },
];

const REGION_Q: Record<Region, string> = {
  Americas: "Americas OR Latin America OR United States OR Canada OR Brazil",
  Europe: "Europe OR European Union OR Brussels",
  Asia: "Asia OR China OR India OR Japan OR ASEAN",
  "Middle East": '"Middle East" OR Gulf OR Israel OR Iran OR Saudi',
  Africa: "Africa OR African Union OR Nigeria OR Kenya OR South Africa",
  Oceania: "Australia OR New Zealand OR Pacific Islands",
};

function RegionColumn({ region, i }: { region: Region; i: number }) {
  const feed = useFeed<NewsData>("news", { q: REGION_Q[region], w: "1d" });
  return (
    <Panel i={i} title={region} actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} />}>
      <NewsList items={feed.data?.data.items} loading={feed.isLoading} error={feed.error} onRetry={feed.refetch} limit={6} dense />
    </Panel>
  );
}

export default function WorldNews() {
  const [params, setParams] = useSearchParams();
  const iso = params.get("country") ?? "";
  const lens = LENSES.find((l) => l.id === params.get("lens")) ?? LENSES[0];
  const [find, setFind] = useState("");
  const [region, setRegion] = useState<Region | "all">("all");
  const country = countryByIso.get(iso) ?? null;

  // Two views of one nation: its own press (sourcecountry), and the world's
  // reporting about it.
  const own = useFeed<NewsData>("news", { q: lens.q, sc: country ? gdeltCountry(country) : "", w: "1d" }, !!country);
  const feed = useFeed<NewsData>("news", { q: country ? `"${country.name}"${lens.q ? ` (${lens.q})` : ""}` : "", w: "1d" }, !!country);

  const list = useMemo(() => {
    const needle = find.trim().toLowerCase();
    return COUNTRIES.filter((c) => (region === "all" || c.region === region) && (!needle || c.name.toLowerCase().includes(needle)));
  }, [find, region]);

  const set = (next: Record<string, string>) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setParams(p, { replace: true });
  };

  return (
    <div className="grid gap-[18px] lg:grid-cols-[320px_1fr] items-start">
      <Panel i={1} pad className="lg:sticky lg:top-36 lg:max-h-[calc(100vh-10rem)] flex flex-col">
        <p className="srf-flabel">{COUNTRIES.length} countries</p>
        <label className="srf-search w-full mb-3">
          <Search />
          <span className="srf-sr">Find a country</span>
          <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a country" />
        </label>
        <div className="srf-chips mb-3">
          {(["all", ...REGIONS] as const).map((r) => (
            <button key={r} type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={region === r} onClick={() => setRegion(r)}>
              {r === "all" ? "All" : r}
            </button>
          ))}
        </div>
        <ul className="overflow-y-auto -mx-2 pr-1 min-h-0 flex-1 max-h-[60vh] lg:max-h-none">
          {list.map((c) => (
            <li key={c.iso2}>
              <button
                type="button"
                onClick={() => {
                  set({ country: c.iso2 });
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={`w-full flex items-center gap-3 px-2 py-1.5 rounded-lg text-left text-[13.5px] transition-colors ${
                  c.iso2 === iso ? "bg-[hsl(var(--gold-mid)/0.12)] text-foreground" : "text-foreground/65 hover:bg-foreground/[0.05] hover:text-foreground"
                }`}
              >
                <span className="text-[17px] leading-none w-6 text-center">{flag(c.iso2)}</span>
                <span className="truncate">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="flex flex-col gap-[18px] min-w-0">
        {country ? (
          <Panel
            i={2}
            title={
              <span className="flex items-center gap-3">
                <span className="text-[30px] leading-none">{flag(country.iso2)}</span> {country.name}
              </span>
            }
            sub={`${country.region} · reporting from the last 24 hours`}
            actions={
              <span className="flex items-center gap-3">
                <LiveBadge at={feed.data?.at} fetching={feed.isFetching} />
                <button className="srf-clear" onClick={() => set({ country: "", lens: "" })}>
                  world view
                </button>
              </span>
            }
          >
            <div className="srf-xscroll mb-4">
              <div className="srf-seg" role="group" aria-label="lens">
                {LENSES.map((l) => (
                  <button key={l.id} type="button" aria-pressed={lens.id === l.id} onClick={() => set({ lens: l.id === "all" ? "" : l.id })}>
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-8 xl:grid-cols-2">
              <div>
                <p className="eyebrow mb-1">from {country.name}'s own press</p>
                <NewsList items={own.data?.data.items} loading={own.isLoading} error={own.error} onRetry={own.refetch} limit={14} lead />
              </div>
              <div>
                <p className="eyebrow mb-1">about {country.name}, worldwide</p>
                <NewsList items={feed.data?.data.items} loading={feed.isLoading} error={feed.error} onRetry={feed.refetch} limit={14} />
              </div>
            </div>
            <p className="srf-hint">Links go to the original publishers, located through the open GDELT index.</p>
          </Panel>
        ) : (
          <>
            <p className="text-[14px] text-foreground/50 px-1">Choose any country on the left to open its desk. Here is the world by region.</p>
            <div className="srf-cards2">
              {REGIONS.map((r, i) => (
                <RegionColumn key={r} region={r} i={i + 2} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
