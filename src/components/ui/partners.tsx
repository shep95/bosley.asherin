import { createRoot } from "react-dom/client";
import { Atom, Castle, CircleDashed, Crown, PenTool, Radar, ScanEye, Ship } from "lucide-react";
import { LogoMarquee, type Logo } from "./logo-marquee";
import "./partners.css";

/** The houses Bosley stands with, drawn as gold lockups. */
export const PARTNERS: Logo[] = [
  { alt: "Aureon", tagline: "ai intelligence gathering and surveillance", icon: <Radar /> },
  { alt: "House of Asher", icon: <Castle /> },
  { alt: "Asherin Empire", icon: <Crown /> },
  { alt: "Adam", icon: <Atom /> },
  { alt: "Zophiel", icon: <ScanEye /> },
  { alt: "Void", icon: <CircleDashed /> },
  { alt: "Noah", icon: <Ship /> },
  { alt: "Whiteboard", icon: <PenTool /> },
];

export function mountPartners() {
  for (const el of document.querySelectorAll<HTMLElement>("[data-partners]")) {
    if (el.dataset.mounted) continue;
    el.dataset.mounted = "1";
    el.replaceChildren();
    createRoot(el).render(<LogoMarquee logos={PARTNERS} />);
  }
}
