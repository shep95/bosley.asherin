/** Number formatting for the desk: compact, honest, tabular. */
/** numbers in the reader's own way (1,234.5 or 1.234,5), from the browser's language */
export const LOCALE = typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";
const nf = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat(LOCALE, o);

export const usd = (v: number | null | undefined, digits?: number) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const d = digits ?? (Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 1 ? 2 : Math.abs(v) >= 0.01 ? 4 : 6);
  return nf({ style: "currency", currency: "USD", minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
};

export const compactUsd = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  const [n, s] = a >= 1e12 ? [v / 1e12, "T"] : a >= 1e9 ? [v / 1e9, "B"] : a >= 1e6 ? [v / 1e6, "M"] : a >= 1e3 ? [v / 1e3, "K"] : [v, ""];
  return `$${(n as number).toFixed(Math.abs(n as number) >= 100 ? 0 : Math.abs(n as number) >= 10 ? 1 : 2)}${s}`;
};

export const compact = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? "—" : nf({ notation: "compact", maximumFractionDigits: 1 }).format(v);

export const int = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : nf({ maximumFractionDigits: 0 }).format(v));

export const num = (v: number | null | undefined, digits = 2) =>
  v == null || !Number.isFinite(v) ? "—" : nf({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);

export const pct = (v: number | null | undefined, digits = 1) => (v == null || !Number.isFinite(v) ? "—" : `${v.toFixed(digits)}%`);

export const signed = (v: number | null | undefined, digits = 2) =>
  v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}%`;


export function ago(iso: string | number | null | undefined): string {
  if (iso == null || iso === "") return "";
  const t = typeof iso === "number" ? iso : new Date(iso).getTime();
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export const median = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/** Flag emoji from an ISO-3166 alpha-2 code. */
export const flag = (iso2: string | null | undefined) =>
  iso2 && /^[A-Za-z]{2}$/.test(iso2)
    ? String.fromCodePoint(...[...iso2.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)))
    : "";

/** Exact money: every digit, cents below $1,000,000, significant decimals for small prices. */
export const exactUsd = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  const d = a >= 1_000_000 ? 0 : a >= 1 ? 2 : a >= 0.01 ? 4 : a >= 0.0001 ? 6 : 8;
  return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD", minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
};

/** Exact count or measure, with a fixed number of decimals. */
export const exact = (v: number | null | undefined, digits = 0) =>
  v == null || !Number.isFinite(v) ? "—" : new Intl.NumberFormat(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);

/** "4s ago", "2m 10s ago": a freshness counter that changes every second. */
export function since(at: string | number | null | undefined, now = Date.now()): string {
  if (at == null || at === "") return "";
  const t = typeof at === "number" ? at : Date.parse(at);
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s ago`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h}h ${m % 60}m ago` : `${Math.floor(h / 24)}d ago`;
}

/** Below this many dollars traded in a day, a market is thin: one trade can move it, so its moves are labelled and kept out of "leaders". */
export const THIN = 1_000_000;
