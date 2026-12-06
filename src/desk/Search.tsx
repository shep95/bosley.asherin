import { useEffect, useMemo, useRef, useState } from "react";
import { Search as SearchIcon } from "lucide-react";
import { useFeed, type NewsData } from "./api";
import { AGENCIES, COUNTRIES, FOUNDERS } from "./catalog";
import { DESKS } from "./desks";
import { ago, flag } from "./format";
import { GLOBAL, INDEXES } from "./markets";
import { OUTLETS } from "./outlets";
import { CHANNELS } from "./streams";

interface Hit {
  group: string;
  title: string;
  sub?: string;
  href: string;
  external?: boolean;
}

/** Everything the desk knows by name, built once: the places a search can take you. */
const INDEX: (Hit & { hay: string })[] = [
  ...DESKS.filter((d) => !d.hidden).map((d) => ({ group: "Desks", title: d.label, sub: d.blurb, href: d.to })),
  ...COUNTRIES.flatMap((c) => [
    { group: "Countries", title: `${flag(c.iso2)} ${c.name}: its own news`, sub: `${OUTLETS[c.iso2]?.length ?? 0} newsrooms`, href: `/global/news?country=${c.iso2}` },
    { group: "Countries", title: `${flag(c.iso2)} ${c.name}: its file`, sub: "figures, markets and press in one place", href: `/global/country?c=${c.iso2}` },
    { group: "Countries", title: `${flag(c.iso2)} ${c.name}: charts`, sub: INDEXES[c.iso2] ? `${INDEXES[c.iso2]!.name} and its currency` : "its currency", href: `/global/charts?country=${c.iso2}` },
  ]),
  ...Object.entries(GLOBAL).map(([id, g]) => ({ group: "Benchmarks", title: g.name, sub: `${g.venue} · ${g.unit}`, href: `/global/charts?b=${id}` })),
  ...Object.entries(INDEXES).map(([iso, x]) => ({ group: "Benchmarks", title: x.name, sub: `${x.venue} stock index`, href: `/global/charts?country=${iso}` })),
  ...Object.entries(OUTLETS).flatMap(([iso, list]) => list.map((o) => ({ group: "Newsrooms", title: o.name, sub: `${flag(iso)} ${o.indie ? "independent / local" : "national"}`, href: `/global/news?country=${iso}` }))),
  ...CHANNELS.map((c) => ({ group: "Live channels", title: c.name, sub: `${flag(c.iso2)} ${c.place ?? c.scope}`, href: "/global/live" })),
  { group: "Founders", title: "Asher Newton", sub: "Aureon", href: "/global/founders" },
  ...FOUNDERS.map((f) => ({ group: "Founders", title: f.name, sub: f.company, href: "/global/founders" })),
  ...AGENCIES.map((a) => ({ group: "Agencies", title: a.short ? `${a.short} · ${a.name}` : a.name, sub: a.kind, href: "/global/agencies" })),
].map((h) => ({ ...h, hay: `${h.title} ${h.sub ?? ""}`.toLowerCase() }));

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
}

/**
 * One search for the whole desk. Type a country, a newsroom, a person, a
 * market or any topic: names jump straight to their place, and any phrase
 * also searches the headlines of every outlet the desk reads. Opens with the
 * button, "/" or Ctrl/⌘ K; arrows move, Enter goes, Esc closes.
 */
export function Search() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const asked = useDebounced(q.trim(), 350);
  const news = useFeed<NewsData>("news", { q: asked }, open && asked.length >= 3);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(input|textarea|select)$/i.test((e.target as HTMLElement)?.tagName ?? "") || (e.target as HTMLElement)?.isContentEditable;
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      input.current?.focus();
    } else if (!open && d.open) d.close();
  }, [open]);

  const hits: Hit[] = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return INDEX.filter((h) => h.group === "Desks");
    const found = INDEX.filter((h) => words.every((w) => h.hay.includes(w)));
    // a name that starts with what was typed comes first
    found.sort((a, b) => Number(b.hay.startsWith(words[0]!) || b.hay.includes(` ${words[0]!}`)) - Number(a.hay.startsWith(words[0]!) || a.hay.includes(` ${words[0]!}`)));
    return found.slice(0, 14);
  }, [q]);
  const stories: Hit[] = (asked.length >= 3 && asked === q.trim() ? news.data?.data.items ?? [] : []).slice(0, 8).map((n) => ({ group: "Headlines", title: n.title, sub: `${n.source} · ${ago(n.published)}`, href: n.url, external: true }));
  const all = [...hits, ...stories];
  useEffect(() => setAt(0), [q]);

  const go = (h: Hit | undefined) => {
    if (!h) return;
    if (h.external) window.open(h.href, "_blank", "noopener,noreferrer");
    else window.location.assign(h.href);
    setOpen(false);
  };

  let last = "";
  return (
    <>
      <button type="button" className="search-open" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <SearchIcon /> <span>search</span> <kbd>/</kbd>
      </button>
      <dialog
        ref={dialog}
        className="search-dialog"
        aria-label="search the desk"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) setOpen(false);
        }}
      >
        <div className="search-box">
          <label className="search-field">
            <SearchIcon />
            <span className="srf-sr">Search countries, newsrooms, people, markets and headlines</span>
            <input
              ref={input}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="a country, a newsroom, a person, a market, or any topic"
              role="combobox"
              aria-expanded="true"
              aria-controls="search-results"
              aria-activedescendant={all[at] ? `sr-${at}` : undefined}
              autoComplete="off"
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setAt((i) => Math.min(all.length - 1, i + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setAt((i) => Math.max(0, i - 1));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  go(all[at]);
                }
              }}
            />
          </label>
          <ul id="search-results" role="listbox" className="search-results">
            {all.map((h, i) => {
              const head = h.group !== last ? ((last = h.group), h.group) : null;
              return (
                <li key={`${h.group}${h.href}${h.title}`} role="presentation" className="search-row" style={{ "--k": Math.min(i, 12) } as React.CSSProperties}>
                  {head && <p className="search-group">{head}</p>}
                  <button type="button" id={`sr-${i}`} role="option" aria-selected={i === at} className="search-hit" onClick={() => go(h)} onPointerMove={() => setAt(i)}>
                    <span className="search-title">{h.title}</span>
                    {h.sub && <span className="search-sub">{h.sub}</span>}
                  </button>
                </li>
              );
            })}
            {asked.length >= 3 && news.isFetching && <li className="search-note">searching the headlines…</li>}
            {q.trim().length > 0 && all.length === 0 && !news.isFetching && <li className="search-note">Nothing on the desk matches that.</li>}
          </ul>
          <p className="search-foot">↑ ↓ to move · Enter to open · Esc to close</p>
        </div>
      </dialog>
    </>
  );
}
