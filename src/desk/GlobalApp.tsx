import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ComponentType, LazyExoticComponent, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MARKETS } from "./catalog";
import { DESKS, GROUPS, TICKER, type Group } from "./desks";
import { ChartLine, ChevronDown, Globe, Sun, Tv } from "lucide-react";
import FrontPage from "./FrontPage";
import { LANGS, useLang, type Lang } from "./i18n";
import { chime, useSound } from "./sound";
import { Tour } from "./Tour";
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
  "/global/predictions": () => import("./pages/Predictions"),
  "/global/trade": () => import("./pages/Trade"),
  "/global/wallet": () => import("./pages/Wallet"),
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

const isOpen = (m: (typeof MARKETS)[number], now: Date) => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: m.tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const h = Number(get("hour")) + Number(get("minute")) / 60;
  return !["Sat", "Sun"].includes(get("weekday")) && h >= m.open[0] && h < m.open[1];
};

/** One pill in the masthead, "markets: 3 of 9 open"; the clocks open under it on demand. */
function MarketsPill() {
  const { t } = useLang();
  const sound = useSound();
  const now = useNow(30_000);
  const [open, setOpen] = useState(false);
  const n = MARKETS.filter((m) => isOpen(m, now)).length;
  const box = useRef<HTMLDivElement>(null);
  // an exchange's opening bell: the dot rings once, then rests
  const was = useRef(n);
  const [ring, setRing] = useState(false);
  useEffect(() => {
    if (n > was.current) {
      setRing(true);
      chime(784);
      const id = window.setTimeout(() => setRing(false), 1600);
      was.current = n;
      return () => window.clearTimeout(id);
    }
    was.current = n;
  }, [n]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close as EventListener);
    document.addEventListener("keydown", close as EventListener);
    return () => {
      document.removeEventListener("pointerdown", close as EventListener);
      document.removeEventListener("keydown", close as EventListener);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" className="markets-pill" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={`w-1.5 h-1.5 rounded-full ${n ? "bg-[#879A39] shadow-[0_0_8px_rgb(135_154_57/0.8)]" : "bg-foreground/30"}${ring ? " bell-ring" : ""}`} />
        {n}/{MARKETS.length} {t("markets open")}
        <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="markets-pop" role="dialog" aria-label="exchange clocks">
          <WorldClocks />
          <label className="sound-pick">
            <input type="checkbox" checked={sound.on} onChange={sound.toggle} /> a soft tone when an exchange opens or an alert arrives
          </label>
        </div>
      )}
    </div>
  );
}

/** Local time and open/closed status for nine exchanges (weekday sessions). */
function WorldClocks() {
  const now = useNow(15_000);
  return (
    <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {MARKETS.map((m) => {
        const parts = new Intl.DateTimeFormat("en-GB", { timeZone: m.tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(now);
        const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
        const h = Number(get("hour")) + Number(get("minute")) / 60;
        const weekend = ["Sat", "Sun"].includes(get("weekday"));
        const open = !weekend && h >= m.open[0] && h < m.open[1];
        return (
          <li key={m.city} className="shrink-0 rounded-xl border border-foreground/[0.14] bg-[rgb(16_15_15/0.5)] px-3 py-2 backdrop-blur-xl">
            <p className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.1em] text-foreground/70">
              <span className={`w-1.5 h-1.5 rounded-full ${open ? "bg-[#879A39] shadow-[0_0_8px_rgb(135_154_57/0.8)]" : "bg-foreground/30"}`} />
              {m.ex}
            </p>
            <p className="mt-0.5 font-mono text-[15px] text-foreground/90 tabular-nums">
              {get("hour")}:{get("minute")}
              <span className="ml-1.5 text-[12px] text-foreground/60 font-sans">{m.city}</span>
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
  const langApi = useLang();
  const [path, setPath] = useState(initial);
  // which way the reader moved along the desks: the new one slides in from that side
  const [dir, setDir] = useState<"left" | "right" | null>(null);
  const groupsRow = useRef<HTMLDivElement>(null);
  const [ind, setInd] = useState<{ x: number; w: number } | null>(null);
  const desk = DESKS.find((d) => d.to === path) ?? DESKS[0]!;
  const View = VIEWS[desk.to]!;
  const tabs = useRef<HTMLElement>(null);
  const main = useRef<HTMLDivElement>(null);
  // the highlight under the sections slides to the chosen one
  useLayoutEffect(() => {
    const row = groupsRow.current;
    const on = row?.querySelector<HTMLElement>('a[aria-current="true"]');
    if (row && on) setInd({ x: on.offsetLeft, w: on.offsetWidth });
  }, [desk.group]);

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

  // one count for this desk, today: no cookie, no address, nothing else (see /api/hit)
  useEffect(() => {
    try {
      navigator.sendBeacon?.("/api/hit", JSON.stringify({ desk: embedded ? "/" : path }));
    } catch {
      /* a blocked beacon changes nothing */
    }
  }, [path, embedded]);

  const choose = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (to === path) return;
    const order = (p: string) => DESKS.findIndex((d) => d.to === p);
    setDir(order(to) > order(path) ? "right" : "left");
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

  if (embedded)
    return (
      <QueryClientProvider client={client}>
        <div className="desk-root srf is-embedded">
          <FrontPage />
          <Reader />
        </div>
      </QueryClientProvider>
    );

  const group = desk.group;
  const { t, lang, set: setLang, dir: textDir } = langApi;

  const inGroup = DESKS.filter((d) => d.group === group && (!d.hidden || d.to === desk.to));
  const first = (g: Group) => DESKS.find((d) => d.group === g && !d.hidden)!.to;
  const sectionOf = (g: Group) => (g === group ? desk.to : first(g));

  return (
    <QueryClientProvider client={client}>
      <div className="desk-root srf">
        {TICKER.has(desk.to) && <MarketTicker />}
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 pt-6 sm:pt-8">
          <div className="desk-mast">
            <div key={desk.to} className="route-enter min-w-0">
              <p className="srf-eyebrow">
                <span className="live-dot" /> Bosley Global Desk · <UtcClock />
              </p>
              <h1 className="desk-title">
                {desk.title.split(" ").slice(0, -1).join(" ")} <em>{desk.title.split(" ").slice(-1)}</em>
              </h1>
              <p className="desk-blurb">{desk.blurb}</p>
            </div>
            <div className="desk-tools">
              <Search />
              <label className="lang-pick">
                <span className="srf-sr">{t("language")}</span>
                <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t("language")}>
                  {Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <DeskExport client={client} title={desk.title} />
              <MarketsPill />
            </div>
          </div>
        </div>

        {/* two rows pinned under the header: the sections, then the desks of the chosen one */}
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 mt-4 desk-sticky sticky top-[64px] sm:top-[72px] z-30">
          <nav aria-label="sections" className="desk-groups hidden sm:block" dir={textDir}>
            <div ref={groupsRow} className="srf-seg desk-tabs backdrop-blur-2xl relative">
              {ind && <span className="desk-ind" aria-hidden="true" style={{ transform: `translateX(${ind.x}px)`, width: ind.w }} />}
              {GROUPS.map((g) => (
                <a key={g.id} href={sectionOf(g.id)} aria-current={g.id === group ? "true" : undefined} onClick={choose(sectionOf(g.id))} onPointerEnter={() => preloadDesk(sectionOf(g.id))}>
                  {t(g.label)}
                </a>
              ))}
            </div>
          </nav>
          {inGroup.length > 1 && (
            <nav ref={tabs} dir={textDir} aria-label="desks" className="srf-xscroll desk-tabrow desk-subtabs -mx-4 px-4 sm:mx-0 sm:px-0 py-2">
              {inGroup.map((d) => (
                <a
                  key={d.to}
                  href={d.to}
                  aria-current={d.to === desk.to ? "page" : undefined}
                  onClick={choose(d.to)}
                  onPointerEnter={() => preloadDesk(d.to)}
                  onFocus={() => preloadDesk(d.to)}
                  onTouchStart={() => preloadDesk(d.to)}
                >
                  {t(d.label)}
                </a>
              ))}
            </nav>
          )}
        </div>

        <div key={desk.to} ref={main} className={`srf-main route-enter${dir ? ` from-${dir}` : ""} !pt-5`} role="region" aria-label={desk.label}>
          <Offline />
          <DeskBoundary>
            <Suspense fallback={<Skeleton rows={10} className="srf-card srf-pad" />}>
              <View />
            </Suspense>
          </DeskBoundary>
        </div>

        {/* on a phone the sections live at the bottom, under the thumb */}
        <nav aria-label="sections" className="desk-bottombar sm:hidden" dir={textDir}>
          {GROUPS.map((g) => {
            const Icon = ICONS[g.id];
            return (
              <a key={g.id} href={sectionOf(g.id)} aria-current={g.id === group ? "true" : undefined} onClick={choose(sectionOf(g.id))}>
                <Icon size={19} aria-hidden="true" />
                <span>{t(g.label)}</span>
              </a>
            );
          })}
        </nav>
        <Tour />
        <Reader />
      </div>
    </QueryClientProvider>
  );
}

const ICONS: Record<Group, typeof Globe> = { overview: Sun, world: Globe, markets: ChartLine, watch: Tv };
