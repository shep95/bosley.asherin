import { lazy, Suspense, useEffect, useState } from "react";
import type { ComponentType, LazyExoticComponent } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MARKETS } from "./catalog";
import { DESKS } from "./desks";
import { Skeleton } from "./kit";
import MarketTicker from "./MarketTicker";
import { Search } from "./Search";
import { importPinsFromLink } from "./pins";
import "./desk.css";

/**
 * The Global Desk: one React island per desk page (client-only, so no style
 * attributes ever reach the HTML and the strict CSP holds). Each desk's code
 * is its own chunk; a page loads only the desk it shows.
 */
const VIEWS: Record<string, LazyExoticComponent<ComponentType>> = {
  "/global": lazy(() => import("./pages/Overview")),
  "/global/country": lazy(() => import("./pages/Country")),
  "/global/countries": lazy(() => import("./pages/Countries")),
  "/global/wealth": lazy(() => import("./pages/Wealth")),
  "/global/living": lazy(() => import("./pages/Living")),
  "/global/banks": lazy(() => import("./pages/Banks")),
  "/global/crypto": lazy(() => import("./pages/Crypto")),
  "/global/news": lazy(() => import("./pages/WorldNews")),
  "/global/charts": lazy(() => import("./pages/Charts")),
  "/global/live": lazy(() => import("./pages/Live")),
  "/global/technology": lazy(() => import("./pages/Technology")),
  "/global/elections": lazy(() => import("./pages/Elections")),
  "/global/travel": lazy(() => import("./pages/Travel")),
  "/global/founders": lazy(() => import("./pages/Founders")),
  "/global/agencies": lazy(() => import("./pages/Agencies")),
};

const client = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

/** Local time and open/closed status for nine exchanges (weekday sessions). */
function WorldClocks() {
  const now = useNow(15_000);
  return (
    <ul className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {MARKETS.map((m) => {
        const parts = new Intl.DateTimeFormat("en-GB", { timeZone: m.tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(now);
        const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
        const h = Number(get("hour")) + Number(get("minute")) / 60;
        const weekend = ["Sat", "Sun"].includes(get("weekday"));
        const open = !weekend && h >= m.open[0] && h < m.open[1];
        return (
          <li key={m.city} className="shrink-0 rounded-xl border border-foreground/[0.14] bg-[hsl(30_35%_5%/0.5)] px-3 py-2 backdrop-blur-xl">
            <p className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.18em] text-foreground/70">
              <span className={`w-1.5 h-1.5 rounded-full ${open ? "bg-[hsl(140_70%_72%)] shadow-[0_0_8px_hsl(140_70%_72%/0.8)]" : "bg-foreground/30"}`} />
              {m.ex}
            </p>
            <p className="mt-0.5 font-mono text-[15px] text-foreground/90 tabular-nums">
              {get("hour")}:{get("minute")}
              <span className="ml-1.5 text-[10.5px] text-foreground/60 font-sans">{m.city}</span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The desks are tabs, not pages: choosing one swaps the view in place (its
 * code loads on first use and stays), the address bar follows with
 * pushState so links and the back button still work. `embedded` is the
 * version on the home page: no ticker or masthead, the same tabs.
 */
export default function GlobalApp({ path: initial, embedded = false }: { path: string; embedded?: boolean }) {
  const [path, setPath] = useState(initial);
  const desk = DESKS.find((d) => d.to === path) ?? DESKS[0]!;
  const View = VIEWS[desk.to]!;
  const now = useNow(1000);

  useEffect(() => {
    if (embedded) return;
    const on = () => setPath(window.location.pathname.replace(/\/$/, "") || "/global");
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, [embedded]);

  useEffect(() => importPinsFromLink(), []);

  const choose = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (to === path) return;
    setPath(to);
    if (!embedded) {
      window.history.pushState(null, "", to);
      const d = DESKS.find((x) => x.to === to);
      if (d) document.title = `${d.title} · global desk · Bosley`;
    }
  };

  return (
    <QueryClientProvider client={client}>
      <div className={`desk-root srf${embedded ? " is-embedded" : ""}`}>
        {!embedded && <MarketTicker />}
        <div className={`max-w-[1320px] mx-auto px-4 sm:px-8 ${embedded ? "pt-2" : "pt-10 sm:pt-14"}`}>
          {embedded ? (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="srf-eyebrow">
                  <span className="live-dot" /> the global desk · live ·{" "}
                  <time className="font-mono normal-case tracking-normal text-foreground/70" dateTime={now.toISOString()}>
                    {now.toUTCString().slice(17, 25)} UTC
                  </time>
                </p>
                <h2 className="srf-h1 !text-[clamp(2rem,4.6vw,3.6rem)]">
                  The world, <em>live</em>
                </h2>
              </div>
              <div className="flex items-center gap-4">
                <Search />
                <a href={desk.to} className="srf-clear !text-[14px]">open full desk →</a>
              </div>
            </div>
          ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
            <div key={desk.to} className="route-enter">
              <p className="srf-eyebrow">
                <span className="live-dot" /> Bosley Global Desk ·{" "}
                <time className="font-mono normal-case tracking-normal text-foreground/70" dateTime={now.toISOString()}>
                  {now.toUTCString().slice(17, 25)} UTC
                </time>
              </p>
              <h1 className="srf-h1">
                {desk.title.split(" ").slice(0, -1).join(" ")} <em>{desk.title.split(" ").slice(-1)}</em>
              </h1>
              <p className="srf-lede">{desk.blurb}</p>
            </div>
            <div className="lg:max-w-[560px] min-w-0 grid gap-3">
              <div className="lg:justify-self-end"><Search /></div>
              <div className="min-w-0"><WorldClocks /></div>
            </div>
          </div>
          )}

        </div>

        {/* the tabs' own layer spans the whole desk, so they stay pinned under the header all the way down */}
        <div className={`max-w-[1320px] mx-auto px-4 sm:px-8 mt-6 ${embedded ? "" : "sticky top-[64px] sm:top-[72px] z-30 max-sm:bg-[rgb(8_6_3/0.72)] max-sm:backdrop-blur-xl"}`}>
            <nav aria-label="desks" className="srf-xscroll -mx-4 px-4 sm:mx-0 sm:px-0 py-2">
              <div className="srf-seg desk-tabs backdrop-blur-2xl !bg-[hsl(30_35%_4%/0.88)] shadow-[0_12px_32px_-12px_rgb(0_0_0/0.7)]">
                {DESKS.map((d) => (
                  <a
                    key={d.to}
                    href={d.to}
                    aria-current={d.to === desk.to ? "page" : undefined}
                    onClick={choose(d.to)}
                  >
                    {d.label}
                  </a>
                ))}
              </div>
            </nav>
        </div>

        <div key={desk.to} className="srf-main route-enter !pt-6" role="region" aria-label={desk.label}>
          <Suspense fallback={<Skeleton rows={10} className="srf-card srf-pad" />}>
            <View />
          </Suspense>
        </div>
      </div>
    </QueryClientProvider>
  );
}
