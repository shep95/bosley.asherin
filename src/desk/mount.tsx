import { createRoot } from "react-dom/client";
import GlobalApp from "./GlobalApp";

/** Mounts the Global Desk into #desk. Rendered on the client only, so no
    style attributes ever appear in the served HTML (style-src 'self'). */
export function mount() {
  const el = document.getElementById("desk");
  if (!el || el.dataset.mounted) return;
  el.dataset.mounted = "1";
  createRoot(el).render(<GlobalApp path={el.dataset.path ?? "/global"} />);
}
