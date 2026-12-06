import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useFeed, type NewsData } from "../api";
import { AGENCIES, AGENCY_KINDS, COUNTRIES, placeName, type Agency } from "../catalog";
import { flag } from "../format";
import { Kpi, LiveBadge, NewsList, Panel } from "../kit";
import { ValueMap } from "../viz";

const label = (a: Agency) => a.short ?? a.name;
const query = (a: Agency) => (a.short && a.short !== a.name ? `"${a.name}" OR "${a.short}"` : `"${a.name}"`);

export default function Agencies() {
  const [kind, setKind] = useState<Agency["kind"] | "all">("all");
  const [find, setFind] = useState("");
  const [sel, setSel] = useState<Agency | null>(null);
  const [nation, setNation] = useState("");

  const groups = useMemo(() => {
    const n = find.trim().toLowerCase();
    const list = AGENCIES.filter((a) => (kind === "all" || a.kind === kind) && (!n || `${a.name} ${a.short ?? ""} ${placeName(a.country)}`.toLowerCase().includes(n)));
    const by = new Map<string, Agency[]>();
    for (const a of list) by.set(a.country, [...(by.get(a.country) ?? []), a]);
    return [...by.entries()].sort((a, b) => placeName(a[0]).localeCompare(placeName(b[0])));
  }, [kind, find]);

  const space = useFeed<NewsData>("news", { wire: "agencies" }, !sel && !nation);
  const science = useFeed<NewsData>("news", { wire: "science" }, !sel && !nation);
  const one = useFeed<NewsData>("news", { q: sel ? query(sel) : "", w: "7d" }, !!sel);
  const nat = COUNTRIES.find((c) => c.iso2 === nation);
  const natFeed = useFeed<NewsData>(
    "news",
    { q: nat ? `"${nat.name}" (ministry OR "research agency" OR "science" OR "space agency" OR "national laboratory" OR government research)` : "", w: "7d" },
    !!nat && !sel,
  );

  return (
    <>
      <section className="srf-kpis" aria-label="coverage">
        <Kpi i={1} label="Agencies indexed" value={AGENCIES.length} foot="space, science, health, defence R&D" />
        <Kpi i={2} label="Nations & blocs" value={new Set(AGENCIES.map((a) => a.country)).size} foot="plus every country by search" />
        <Kpi i={3} label="Space agencies" value={AGENCIES.filter((a) => a.kind === "Space").length} foot="national & multinational" />
        <Kpi i={4} label="Research bodies" value={AGENCIES.filter((a) => a.kind === "Research institute" || a.kind === "Science funding").length} foot="institutes & funders" />
      </section>

      <Panel i={2} title={kind === "all" ? "Where the agencies are" : `Where the ${kind.toLowerCase()} agencies are`} sub="How many agencies of the chosen kind each nation has on the public record. Choose a country to list them.">
        <ValueMap
          values={new Map(groups.filter(([iso]) => /^[A-Z]{2}$/.test(iso)).map(([iso, list]) => [iso, list.length]))}
          format={(v) => `${v} ${v === 1 ? "agency" : "agencies"}`}
          label={`Agencies per nation${kind === "all" ? "" : `, ${kind.toLowerCase()}`}`}
          hrefOf={(iso) => `#agency-${iso}`}
        />
      </Panel>

      <div className="grid gap-[18px] lg:grid-cols-[1fr_1.1fr] items-start">
        <Panel i={2} className="min-w-0">
          <div className="flex flex-wrap gap-3">
            <label className="srf-search flex-1">
              <Search />
              <span className="srf-sr">Find an agency</span>
              <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find an agency or country" />
            </label>
            <label className="srf-search">
              <span className="srf-sr">Any country's government research</span>
              <select
                value={nation}
                onChange={(e) => {
                  setNation(e.target.value);
                  setSel(null);
                }}
              >
                <option value="" className="bg-[#100F0F]">Any country…</option>
                {COUNTRIES.map((c) => (
                  <option key={c.iso2} value={c.iso2} className="bg-[#100F0F]">
                    {flag(c.iso2)} {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="srf-chips mt-3 mb-4">
            <button type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={kind === "all"} onClick={() => setKind("all")}>
              All kinds
            </button>
            {AGENCY_KINDS.map((k) => (
              <button key={k} type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={kind === k} onClick={() => setKind(k)}>
                {k}
              </button>
            ))}
          </div>
          <div className="space-y-5 max-h-[70vh] overflow-y-auto pr-1">
            {groups.map(([code, list]) => (
              <div key={code} id={`agency-${code}`} className="scroll-mt-40">
                <p className="eyebrow mb-2 flex items-center gap-2">
                  <span className="text-[15px] tracking-normal">{flag(code) || "◆"}</span> {placeName(code)}
                </p>
                <ul className="grid sm:grid-cols-2 gap-1.5">
                  {list.map((a) => (
                    <li key={a.name}>
                      <button
                        type="button"
                        onClick={() => {
                          setSel(sel?.name === a.name ? null : a);
                          setNation("");
                        }}
                        aria-pressed={sel?.name === a.name}
                        className={`w-full text-left rounded-xl border px-3 py-2 transition-colors ${
                          sel?.name === a.name
                            ? "border-[hsl(var(--gold-mid)/0.5)] bg-[hsl(var(--gold-mid)/0.1)]"
                            : "border-foreground/[0.07] bg-foreground/[0.02] hover:border-foreground/15"
                        }`}
                      >
                        <span className="block text-[13.5px] text-foreground">{label(a)}</span>
                        <span className="block text-[11.5px] text-foreground/40 truncate">
                          {a.short ? a.name : ""} {a.short ? "·" : ""} {a.kind}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Panel>

        <div className="flex flex-col gap-[18px] lg:sticky lg:top-36">
          {sel ? (
            <Panel
              i={3}
              title={sel.name}
              sub={`${placeName(sel.country)} · ${sel.kind}`}
              actions={
                <span className="flex items-center gap-3">
                  <LiveBadge at={one.data?.at} fetching={one.isFetching} />
                  <button className="srf-clear" onClick={() => setSel(null)}>
                    back
                  </button>
                </span>
              }
            >
              <NewsList items={one.data?.data.items} loading={one.isLoading} error={one.error} onRetry={one.refetch} limit={14} lead />
            </Panel>
          ) : nat ? (
            <Panel i={3} title={`${flag(nat.iso2)} ${nat.name}`} sub="Government, ministries and research agencies, last week." actions={<LiveBadge at={natFeed.data?.at} fetching={natFeed.isFetching} />}>
              <NewsList items={natFeed.data?.data.items} loading={natFeed.isLoading} error={natFeed.error} onRetry={natFeed.refetch} limit={14} lead />
            </Panel>
          ) : (
            <>
              <Panel i={3} title="From the agencies" sub="NASA and ESA — their own press feeds." actions={<LiveBadge at={space.data?.at} fetching={space.isFetching} />}>
                <NewsList items={space.data?.data.items} loading={space.isLoading} error={space.error} onRetry={space.refetch} limit={7} dense />
              </Panel>
              <Panel i={4} title="From the journals" sub="Nature, ScienceDaily and Phys.org — their own feeds.">
                <NewsList items={science.data?.data.items} loading={science.isLoading} error={science.error} onRetry={science.refetch} limit={7} dense />
              </Panel>
            </>
          )}
        </div>
      </div>
    </>
  );
}
