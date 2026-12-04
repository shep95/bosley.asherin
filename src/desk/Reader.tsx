import { useEffect, useRef, useSyncExternalStore } from "react";
import type { MouseEvent } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { useFeed } from "./api";
import { ago } from "./format";
import { Skeleton } from "./kit";

/**
 * Read a story without leaving Bosley. A headline anywhere on the desk
 * opens here: the publisher's own words, fetched from its page on request,
 * set in the desk's type. The original stays one tap away, and is where a
 * page that keeps its words behind a script or a sign-in sends you.
 */
interface Asked { url: string; title: string; source: string }
interface ArticleData { url: string; site: string; title: string; byline: string | null; published: string | null; blocks: { t: "p" | "h" | "q"; text: string }[]; words: number }

let asked: Asked | null = null;
const listeners = new Set<() => void>();
const set = (a: Asked | null) => { asked = a; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

/** For a headline's link: a plain click reads here; a modified click (new tab, new window) still goes to the publisher. */
export const readHere = (item: Asked) => (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || !/^https:\/\//.test(item.url)) return;
  e.preventDefault();
  set(item);
};

export default function Reader() {
  const item = useSyncExternalStore(subscribe, () => asked, () => null);
  const dialog = useRef<HTMLDialogElement>(null);
  const feed = useFeed<ArticleData>("read", { u: item?.url ?? "" }, !!item);
  const a = feed.data?.data;

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (item && !d.open) d.showModal();
    if (!item && d.open) d.close();
  }, [item]);

  return (
    <dialog ref={dialog} className="reader" aria-label={item?.title ?? "reader"} onClose={() => set(null)} onClick={(e) => e.target === dialog.current && set(null)}>
      {item && (
        <article className="reader-page">
          <header className="reader-bar">
            <span className="reader-site">{a?.site ?? item.source}</span>
            <a className="srf-clear" href={item.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">
              original <ArrowUpRight className="inline w-3.5 h-3.5" />
            </a>
            <button type="button" className="reader-x" onClick={() => set(null)} aria-label="close">
              <X />
            </button>
          </header>
          <div className="reader-body">
            <h2 className="reader-title">{a?.title || item.title}</h2>
            {a && (
              <p className="reader-meta">
                {[a.byline, a.published ? ago(a.published) : null, `${a.words.toLocaleString()} words`, `${Math.max(1, Math.round(a.words / 230))} min`].filter(Boolean).join(" · ")}
              </p>
            )}
            {feed.isLoading && <Skeleton rows={9} className="mt-6" />}
            {feed.error && !a && (
              <div className="reader-fail">
                <p>{feed.error instanceof Error ? feed.error.message : "This page could not be read here."}</p>
                <a className="srf-chip" href={item.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">
                  read it on {item.source} <ArrowUpRight className="inline w-3.5 h-3.5" />
                </a>
              </div>
            )}
            {a?.blocks.map((b, i) => (b.t === "h" ? <h3 key={i}>{b.text}</h3> : b.t === "q" ? <blockquote key={i}>{b.text}</blockquote> : <p key={i}>{b.text}</p>))}
            {a && (
              <p className="reader-foot">
                These are {a.site}'s words, read from its own page a moment ago and shown as text only. Pictures, video and anything behind a sign-in stay on{" "}
                <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">the original</a>.
              </p>
            )}
          </div>
        </article>
      )}
    </dialog>
  );
}
