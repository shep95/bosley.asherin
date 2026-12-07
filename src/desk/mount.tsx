import { createRoot } from "react-dom/client";
import GlobalApp, { preloadDesk } from "./GlobalApp";

/** Mounts the Global Desk into #desk. Rendered on the client only, so no
    style attributes ever appear in the served HTML (style-src 'self'). */
/**
 * The offline worker, registered from the desk only. The site's CSP allows
 * exactly one Trusted Types policy, "bosley-sw", and this policy accepts
 * exactly one address; anything else throws.
 */
function registerOffline() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const tt = (window as unknown as { trustedTypes?: { createPolicy: (n: string, o: { createScriptURL: (u: string) => string }) => { createScriptURL: (u: string) => string } } }).trustedTypes;
    const url = tt
      ? tt.createPolicy("bosley-sw", { createScriptURL: (u) => { if (u !== "/offline-sw.js") throw new TypeError("only the offline worker"); return u; } }).createScriptURL("/offline-sw.js")
      : "/offline-sw.js";
    void navigator.serviceWorker.register(url as unknown as string, { scope: "/" }).catch(() => {});
  } catch {
    /* the policy exists already, or the browser refuses: the desk works without it */
  }
}

export function mount() {
  registerOffline();
  for (const el of document.querySelectorAll<HTMLElement>("[data-desk]")) {
    if (el.dataset.mounted) continue;
    el.dataset.mounted = "1";
    // the desk's own code starts downloading now, alongside React starting up, not after it
    preloadDesk(el.dataset.path ?? "/global");
    createRoot(el).render(<GlobalApp path={el.dataset.path ?? "/global"} embedded={el.dataset.embedded === "1"} />);
  }
}
