/**
 * Who owns the voice. Each newsroom the world wire and the desks read most,
 * labelled by who controls or pays for it, so a reader can weigh a headline
 * knowing whose it is. Nothing is hidden or down-ranked because of its label.
 *
 *   state         run or editorially controlled by a government
 *   state-funded  paid for by a government, with a stated editorial independence
 *   public        a public-service broadcaster, publicly funded and independent by law or charter
 *   private       privately owned (company, trust, family or non-profit)
 *
 * Sources: each outlet's own "about" and ownership pages, and the public
 * record (Wikidata "owned by" / "funded by"). See /methodology#ownership.
 * An outlet not listed here shows no label: unknown is not the same as private.
 */
export type Owner = "state" | "state-funded" | "public" | "private";

export const OWNERSHIP: Record<string, Owner> = {
  // state
  TASS: "state",
  "RT News": "state",
  RT: "state",
  CGTN: "state",
  "CGTN Español": "state",
  "CGTN Français": "state",
  "CGTN Arabic": "state",
  Xinhua: "state",
  "Global Times": "state",
  "China Daily": "state",
  "Tehran Times": "state",
  "Press TV": "state",
  "TRT World": "state",
  "TRT Arabi": "state",
  "TRT Haber": "state",
  "Anadolu Agency": "state",
  telesur: "state",
  teleSUR: "state",
  KCNA: "state",
  // state-funded
  "Al Jazeera": "state-funded",
  "Al Jazeera Arabic": "state-funded",
  "Al Jazeera Mubasher": "state-funded",
  CNA: "state-funded",
  "Al Ekhbariya": "state",
  // public service
  "BBC News": "public",
  BBC: "public",
  DW: "public",
  "DW English": "public",
  "France 24": "public",
  "France 24 English": "public",
  "NHK World-Japan": "public",
  NHK: "public",
  NPR: "public",
  "CBC News": "public",
  "ABC Australia": "public",
  RNZ: "public",
  "PBS NewsHour": "public",
  Arirang: "public",
  SABC: "public",
  "SABC News": "public",
  tagesschau24: "public",
  "RTP Notícias": "public",
  // private
  "The Guardian": "private",
  "The New York Times": "private",
  CNBC: "private",
  "South China Morning Post": "private",
  "The Hindu": "private",
  "The Japan Times": "private",
  "Premium Times": "private",
  "Daily Maverick": "private",
  "Capital FM": "private",
  MyJoyOnline: "private",
  "Buenos Aires Times": "private",
  "Mexico News Daily": "private",
  "The Jerusalem Post": "private",
  TechCrunch: "private",
  "The Verge": "private",
  "Ars Technica": "private",
  Wired: "private",
  "MIT Technology Review": "private",
  "Rest of World": "private",
  "IEEE Spectrum": "private",
  CoinDesk: "private",
  Cointelegraph: "private",
  Decrypt: "private",
  "Bitcoin Magazine": "private",
  "Fox News": "private",
  "ABC News": "private",
  "CBS News": "private",
  Politico: "private",
  "The Hill": "private",
  "Bloomberg Television": "private",
  "Bloomberg Europe": "private",
  "Bloomberg Asia": "private",
  Newsmax: "private",
  WION: "private",
  "NDTV 24x7": "private",
  "India Today": "private",
  "Al Mayadeen": "private",
};

export const ownerOf = (source: string): Owner | null => OWNERSHIP[source] ?? null;

export const OWNER_LABEL: Record<Owner, string> = {
  state: "state",
  "state-funded": "state-funded",
  public: "public",
  private: "private",
};

/** "this wire: 40% public, 25% state" — the mix of who owns the voices in a list of headlines. */
export function ownershipMix(sources: string[]): { owner: Owner | "unknown"; share: number }[] {
  const n = sources.length || 1;
  const count = new Map<Owner | "unknown", number>();
  for (const s of sources) {
    const o = ownerOf(s) ?? "unknown";
    count.set(o, (count.get(o) ?? 0) + 1);
  }
  return [...count].map(([owner, c]) => ({ owner, share: c / n })).sort((a, b) => b.share - a.share);
}
