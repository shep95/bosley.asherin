import { Component, lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ComponentType, LazyExoticComponent, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MARKETS } from "./catalog";
import { DESKS } from "./desks";
import { DeskExport } from "./report";
import { Skeleton } from "./kit";
import MarketTicker from "./MarketTicker";
import { Search } from "./Search";
import { importPinsFromLink } from "./pins";
import Reader from "./Reader";
import "./desk.css";

/**
 * The Global Desk: one React island per desk page (client-only, so no style
 * attributes ever reach the HTML and the strict CSP holds). Each desk's code
 * is its own chunk; a page loads only the desk it shows.
 */
const LOADERS: Record<string, () => Promise<{ default: ComponentType }>> = {
  "/global": () => import("./pages/Overview"),
  "/global/country": () => import("./pages/Country"),
  "/global/countries": () => import("./pages/Countries"),
  "/global/wealth": () => import("./pages/Wealth"),
  "/global/living": () => import("./pages/Living"),
  "/global/banks": () => import("./pages/Banks"),
  "/global/crypto": () => import("./pages/Crypto"),
  "/global/news": () => import("./pages/WorldNews"),
  "/global/charts": () => import("./pages/Charts"),
  "/global/live": () => import("./pages/Live"),
  "/global/technology": () => import("./pages/Technology"),
  "/global/elections": () => import("./pages/Elections"),
  "/global/travel": () => import("./pages/Travel"),
  "/global/founders": () => import("./pages/Founders"),
  "/global/gov": () => import("./pages/Gov"),
  "/global/infra": () => import("./pages/Infra"),
  "/global/entity": () => import("./pages/Entity"),
  "/global/agencies": () => import("./pages/Agencies"),
};
const VIEWS: Record<string, LazyExoticComponent<ComponentType>> = Object.fromEntries(Object.entries(LOADERS).map(([k, load]) => [k, lazy(load)]));

/** Start fetching a desk's code before it is asked for (on hover, focus or first touch of its tab). */
export const preloadDesk = (to: string) => void LOADERS[to]?.().catch(() => undefined);

const client = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

/** The UTC clock ticks on its own, so a second passing redraws these eight characters and nothing else. */
function UtcClock() {
  const now = useNow(1000);
  return (
    <time className="font-mono normal-case tracking-normal text-foreground/70" dateTime={now.toISOString().slice(0, 19) + "Z"}>
      {now.toUTCString().slice(17, 25)} UTC
    </time>
  );
}

const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};
/** Says so when the device loses its connection; the figures already on screen stay. */
function Offline() {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <p role="status" className="desk-offline">
      <span className="desk-offline-dot" /> You are offline. These are the last figures read; the desk picks up again by itself when the connection returns.
    </p>
  );
}

const STALE_CHUNK = /dynamically imported module|Importing a module script failed|module script/i;
/**
 * One desk failing must not blank the others. A desk whose code can no
 * longer be fetched (the site was updated while this tab stayed open)
 * reloads the page once; anything else gets a plain message and a way back.
 */
class DeskBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    if (!STALE_CHUNK.test(error.message)) return;
    try {
      const last = Number(sessionStorage.getItem("bosley:reloaded") ?? 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem("bosley:reloaded", String(Date.now()));
    } catch { return; }
    window.location.reload();
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="srf-card srf-pad text-center" role="alert">
        <p className="font-display text-[19px] text-foreground/85">This desk could not be drawn.</p>
        <p className="mt-1.5 text-[13px] text-foreground/60 max-w-sm mx-auto">The other desks are unaffected. Reloading usually clears it.</p>
        <button type="button" className="srf-clear mt-3" onClick={() => window.location.reload()}>reload</button>
      </div>
    );
  }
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
          <li key={m.city} className="shrink-0 rounded-xl border border-foreground/[0.14] bg-[rgb(16_15_15/0.5)] px-3 py-2 backdrop-blur-xl">
            <p className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.18em] text-foreground/70">
              <span className={`w-1.5 h-1.5 rounded-full ${open ? "bg-[#879A39] shadow-[0_0_8px_rgb(135_154_57/0.8)]" : "bg-foreground/30"}`} />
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
  const tabs = useRef<HTMLElement>(null);
  const main = useRef<HTMLDivElement>(null);

  // keep the chosen tab in sight on a narrow screen, without moving the page
  useEffect(() => {
    const row = tabs.current;
    const on = row?.querySelector<HTMLElement>("[aria-current]");
    if (!row || !on) return;
    const a = on.getBoundingClientRect();
    const b = row.getBoundingClientRect();
    if (a.left < b.left + 24 || a.right > b.right - 24) row.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
  }, [desk.to]);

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
    // chosen from far down a long desk: start the new one at its top, just under the tabs
    const el = main.current;
    if (el && !embedded) {
      const top = el.getBoundingClientRect().top + window.scrollY - 150;
      if (window.scrollY > top) window.scrollTo(0, top);
    }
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
                  <UtcClock />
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
                <UtcClock />
              </p>
              <h1 className="srf-h1">
                {desk.title.split(" ").slice(0, -1).join(" ")} <em>{desk.title.split(" ").slice(-1)}</em>
              </h1>
              <p className="srf-lede">{desk.blurb}</p>
              <DeskExport client={client} title={desk.title} />
            </div>
            <div className="lg:max-w-[560px] min-w-0 grid gap-3">
              <div className="lg:justify-self-end"><Search /></div>
              <div className="min-w-0"><WorldClocks /></div>
            </div>
          </div>
          )}

        </div>

        {/* the tabs' own layer spans the whole desk, so they stay pinned under the header all the way down */}
        <div className={`max-w-[1320px] mx-auto px-4 sm:px-8 mt-6 ${embedded ? "" : "desk-sticky sticky top-[64px] sm:top-[72px] z-30"}`}>
            <nav ref={tabs} aria-label="desks" className="srf-xscroll desk-tabrow -mx-4 px-4 sm:mx-0 sm:px-0 py-2">
              <div className="srf-seg desk-tabs backdrop-blur-2xl !bg-[rgb(16_15_15/0.88)] shadow-[0_12px_32px_-12px_rgb(16_15_15/0.7)]">
                {DESKS.filter((d) => !d.hidden || d.to === desk.to).map((d) => (
                  <a
                    key={d.to}
                    href={d.to}
                    aria-current={d.to === desk.to ? "page" : undefined}
                    onClick={choose(d.to)}
                    onPointerEnter={() => preloadDesk(d.to)}
                    onFocus={() => preloadDesk(d.to)}
                    onTouchStart={() => preloadDesk(d.to)}
                  >
                    {d.label}
                  </a>
                ))}
              </div>
            </nav>
        </div>

        <div key={desk.to} ref={main} className="srf-main route-enter !pt-6" role="region" aria-label={desk.label}>
          <Offline />
          <DeskBoundary>
            <Suspense fallback={<Skeleton rows={10} className="srf-card srf-pad" />}>
              <View />
            </Suspense>
          </DeskBoundary>
        </div>
        <Reader />
      </div>
    </QueryClientProvider>
  );
}
