import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useFeed, type NewsData } from "../api";
import { FOUNDERS, FOUNDER_SECTORS, type Founder } from "../catalog";
import { flag } from "../format";
import { LiveBadge, NewsList, Panel, usePointerGlow } from "../kit";

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("");

/** A deterministic gold-to-ink monogram so every founder has a face without third-party images. */
function Monogram({ name, size = 44 }: { name: string; size?: number }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = 30 + (h % 30);
  return (
    <span
      aria-hidden="true"
      className="grid place-items-center rounded-full font-display shrink-0"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        color: `hsl(${hue} 70% 86%)`,
        background: `radial-gradient(circle at 30% 25%, hsl(${hue} 60% 40% / 0.9), hsl(${hue} 40% 12%) 70%)`,
        boxShadow: `inset 0 1px 0 hsl(${hue} 80% 80% / 0.35), 0 0 0 1px hsl(${hue} 60% 50% / 0.25)`,
      }}
    >
      {initials(name)}
    </span>
  );
}

function FounderCard({ f, active, onPick, i }: { f: Founder; active: boolean; onPick: () => void; i: number }) {
  const ref = usePointerGlow<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      onClick={onPick}
      aria-pressed={active}
      className={`pane p-3.5 text-left flex items-center gap-3 srf-reveal ${active ? "!border-[hsl(var(--gold-mid)/0.55)]" : ""}`}
      style={{ "--i": Math.min(i, 16) } as React.CSSProperties}
    >
      <Monogram name={f.name} />
      <span className="min-w-0">
        <span className="block text-[14px] text-foreground truncate">{f.name}</span>
        <span className="block text-[12px] text-foreground/45 truncate">
          {flag(f.country)} {f.company}
        </span>
      </span>
    </button>
  );
}

export default function Founders() {
  const [sector, setSector] = useState<Founder["sector"] | "all">("all");
  const [find, setFind] = useState("");
  const [who, setWho] = useState<Founder | null>(null);

  const list = useMemo(() => {
    const n = find.trim().toLowerCase();
    return FOUNDERS.filter((f) => (sector === "all" || f.sector === sector) && (!n || `${f.name} ${f.company}`.toLowerCase().includes(n)));
  }, [sector, find]);

  // The combined wire tracks the first twenty in view (one query, CDN-cached).
  const wireNames = list.slice(0, 20).map((f) => `"${f.name}"`).join(" OR ");
  const wire = useFeed<NewsData>("news", { q: wireNames || '"Elon Musk"', w: "1d" }, !who);
  const person = useFeed<NewsData>("news", { q: who ? `"${who.name}"` : "", w: "7d" }, !!who);

  return (
    <div className="grid gap-[18px] lg:grid-cols-[1fr_1.05fr] items-start">
      <div className="flex flex-col gap-[18px] min-w-0">
        <Panel i={1}>
          <div className="flex flex-wrap gap-3 items-center">
            <label className="srf-search flex-1">
              <Search />
              <span className="srf-sr">Find a founder</span>
              <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a founder or company" />
            </label>
            <span className="text-[12px] font-mono text-foreground/40">{list.length} / 100</span>
          </div>
          <div className="srf-chips mt-3">
            <button type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={sector === "all"} onClick={() => setSector("all")}>
              All sectors
            </button>
            {FOUNDER_SECTORS.map((s) => (
              <button key={s} type="button" className="srf-chip !h-7 !text-[12px]" aria-pressed={sector === s} onClick={() => setSector(s)}>
                {s}
              </button>
            ))}
          </div>
        </Panel>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {list.map((f, i) => (
            <FounderCard key={f.name} f={f} i={i} active={who?.name === f.name} onPick={() => setWho(who?.name === f.name ? null : f)} />
          ))}
        </div>
      </div>

      <div className="lg:sticky lg:top-36">
        {who ? (
          <Panel
            i={2}
            title={
              <span className="flex items-center gap-3">
                <Monogram name={who.name} size={52} />
                <span>
                  {who.name}
                  <span className="block text-[13px] font-sans text-foreground/45 tracking-normal mt-0.5">
                    {flag(who.country)} {who.company} · {who.sector}
                  </span>
                </span>
              </span>
            }
            actions={
              <span className="flex items-center gap-3">
                <LiveBadge at={person.data?.at} fetching={person.isFetching} />
                <button className="srf-clear" onClick={() => setWho(null)}>
                  all founders
                </button>
              </span>
            }
          >
            <NewsList items={person.data?.data.items} loading={person.isLoading} error={person.error} onRetry={person.refetch} limit={14} lead />
          </Panel>
        ) : (
          <Panel i={2} title="The founders' wire" sub="Every story mentioning the founders in view, last 24 hours. Choose a person for their own file." actions={<LiveBadge at={wire.data?.at} fetching={wire.isFetching} />}>
            <NewsList items={wire.data?.data.items} loading={wire.isLoading} error={wire.error} onRetry={wire.refetch} limit={16} lead />
          </Panel>
        )}
      </div>
    </div>
  );
}
