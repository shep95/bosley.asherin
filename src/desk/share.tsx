import { useState } from "react";
import { Share2 } from "lucide-react";

/**
 * Share what is on screen: the device's own share sheet where there is one,
 * otherwise the link is copied. The link is the page's own address, so it
 * opens the same country, chart or comparison for whoever receives it.
 */
export function ShareButton({ title, text, path }: { title: string; text?: string; path?: string }) {
  const [done, setDone] = useState<"" | "copied" | "failed">("");
  const share = async () => {
    const url = path ? new URL(path, location.origin).href : location.href;
    try {
      if (navigator.share) await navigator.share({ title, text: text ?? title, url });
      else {
        await navigator.clipboard.writeText(url);
        setDone("copied");
        window.setTimeout(() => setDone(""), 2200);
      }
    } catch (e) {
      // closing the share sheet is not a failure
      if ((e as Error)?.name === "AbortError") return;
      setDone("failed");
      window.setTimeout(() => setDone(""), 2200);
    }
  };
  return (
    <button type="button" className="pin-btn" onClick={() => void share()} aria-live="polite">
      <Share2 /> {done === "copied" ? "link copied" : done === "failed" ? "could not share" : "share"}
    </button>
  );
}
