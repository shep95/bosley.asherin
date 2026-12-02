import { createRoot } from "react-dom/client";
import GlobalApp from "./GlobalApp";

/** Mounts the Global Desk into #desk. Rendered on the client only, so no
    style attributes ever appear in the served HTML (style-src 'self'). */
export function mount() {
  for (const el of document.querySelectorAll<HTMLElement>("[data-desk]")) {
    if (el.dataset.mounted) continue;
    el.dataset.mounted = "1";
    createRoot(el).render(<GlobalApp path={el.dataset.path ?? "/global"} embedded={el.dataset.embedded === "1"} />);
  }
}
