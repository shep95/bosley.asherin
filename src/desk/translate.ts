import { useEffect, useMemo, useState } from "react";

/**
 * Headlines in the reader's language, translated by the reader's own browser
 * on their own device (the built-in Translator, where the browser has one).
 * Nothing is sent to any service, by us or by anyone: where the browser has
 * no translator, the offer simply does not appear.
 */
interface BrowserTranslator { translate(text: string): Promise<string>; destroy?: () => void }
interface TranslatorFactory {
  availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<"unavailable" | "downloadable" | "downloading" | "available">;
  create(o: { sourceLanguage: string; targetLanguage: string }): Promise<BrowserTranslator>;
}
const factory = (): TranslatorFactory | null => (typeof self !== "undefined" && "Translator" in self ? (self as unknown as { Translator: TranslatorFactory }).Translator : null);

export const readerLanguage = () => (typeof navigator === "undefined" ? "en" : (navigator.language || "en").slice(0, 2).toLowerCase());
export const canTranslate = () => factory() != null;
export const languageName = (code: string) => {
  try {
    return new Intl.DisplayNames([readerLanguage()], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
};

type State = "idle" | "working" | "done" | "unavailable";

/**
 * Translates `texts` (each with its source language) into the reader's
 * language once `on` is set. Returns original → translation, filled as each
 * language finishes.
 */
export function useTranslated(texts: { text: string; lang: string }[], on: boolean) {
  const [map, setMap] = useState<Map<string, string>>(new Map());
  const [state, setState] = useState<State>("idle");
  const to = useMemo(readerLanguage, []);
  const key = useMemo(() => texts.map((t) => `${t.lang}:${t.text}`).join("\n"), [texts]);
  useEffect(() => {
    const T = factory();
    if (!on || !T || !texts.length) return;
    let live = true;
    setState("working");
    void (async () => {
      const byLang = new Map<string, string[]>();
      for (const t of texts) if (t.lang !== to) byLang.set(t.lang, [...(byLang.get(t.lang) ?? []), t.text]);
      let any = false;
      for (const [from, list] of byLang) {
        try {
          if ((await T.availability({ sourceLanguage: from, targetLanguage: to })) === "unavailable") continue;
          const tr = await T.create({ sourceLanguage: from, targetLanguage: to });
          for (const text of list) {
            if (!live) break;
            const out = await tr.translate(text);
            any = true;
            if (live) setMap((m) => new Map(m).set(text, out));
          }
          tr.destroy?.();
        } catch {
          // this pair is not offered by the browser; the originals stay
        }
      }
      if (live) setState(any ? "done" : "unavailable");
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, key, to]);
  return { map, state, to };
}
