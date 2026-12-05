import { isValidElement, useEffect, type ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react";

/**
 * Take the numbers out. Every desk can be saved as an intelligence report:
 * what was read, from where, when, how, what it does not show, and every
 * row, with a fingerprint of the raw data so a copy can be checked against
 * the original. Every table can also be saved as CSV or JSON on its own.
 * Nothing leaves the device: files are built here and handed to the browser.
 */

const SITE = "https://bosley.asherin.com";
const stamp = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, "Z");
const fileStamp = (d = new Date()) => d.toISOString().slice(0, 16).replace(/\D/g, "");
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "bosley";

function save(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ------------------------------------------------------------ findings */

export interface Brief { subject?: string; findings?: string[]; limits?: string[] }
const briefs = new Map<string, Brief>();
/** a desk states its key findings and limits in plain words; the report leads with them */
export function useBrief(brief: Brief | null) {
  const key = typeof window === "undefined" ? "" : window.location.pathname;
  const sig = JSON.stringify(brief);
  useEffect(() => {
    if (brief) briefs.set(key, brief);
    return () => { briefs.delete(key); };
    // the brief is compared by content, not identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, sig]);
}

/* -------------------------------------------------------- data to rows */

type Row = Record<string, string | number | boolean | null>;
interface Table { name: string; rows: Row[]; columns: string[]; total: number }
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const prim = (v: unknown): v is string | number | boolean | null => v === null || ["string", "number", "boolean"].includes(typeof v);

function flatRow(o: Record<string, unknown>): Row {
  const r: Row = {};
  for (const [k, v] of Object.entries(o)) {
    if (prim(v)) r[k] = v;
    else if (Array.isArray(v)) r[k] = v.every(prim) ? v.join("; ") : `${v.length} items`;
    else if (isObj(v)) for (const [k2, v2] of Object.entries(v)) if (prim(v2)) r[`${k}.${k2}`] = v2; else if (Array.isArray(v2) && v2.every(prim)) r[`${k}.${k2}`] = v2.join("; ");
  }
  return r;
}
function table(name: string, list: Record<string, unknown>[]): Table {
  const rows = list.map(flatRow);
  const cols: string[] = [];
  for (const r of rows.slice(0, 400)) for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k);
  return { name, rows, columns: cols.slice(0, 28), total: rows.length };
}
/** every list of records inside an answer becomes a table; loose facts become one more */
export function tablesOf(data: unknown, name = "data", depth = 0): Table[] {
  if (Array.isArray(data)) return data.length && data.every(isObj) ? [table(name, data as Record<string, unknown>[])] : [];
  if (!isObj(data)) return [];
  const out: Table[] = [];
  const facts: Row = {};
  for (const [k, v] of Object.entries(data)) {
    const label = depth ? `${name}.${k}` : k;
    if (prim(v)) facts[k] = v;
    else if (Array.isArray(v)) { if (v.length && v.every(isObj)) out.push(table(label, v as Record<string, unknown>[])); else if (v.every(prim)) facts[k] = v.join("; "); }
    else if (isObj(v) && depth < 2) {
      const vals = Object.values(v);
      if (vals.length > 3 && vals.every(isObj)) out.push(table(label, Object.entries(v).map(([id, x]) => ({ id, ...(x as Record<string, unknown>) }))));
      else out.push(...tablesOf(v, label, depth + 1));
    }
  }
  if (Object.keys(facts).length) out.unshift({ name: depth ? `${name} (facts)` : "facts", rows: Object.entries(facts).map(([field, value]) => ({ field, value })), columns: ["field", "value"], total: Object.keys(facts).length });
  return out;
}

/* ------------------------------------------------------------ formats */

const cell = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function csv(t: { columns: string[]; rows: Row[] }, meta: string[]) {
  return [...meta.map((m) => `# ${m.replace(/\n/g, " ")}`), t.columns.map(cell).join(","), ...t.rows.map((r) => t.columns.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";
}
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
async function sha256(text: string) {
  try {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch { return "unavailable in this browser"; }
}

export interface Read { src: string; params: Record<string, string>; at: string; data: unknown }
const sourceOf = (r: Read) => {
  const d = r.data as Record<string, unknown> | null;
  const s = d && (typeof d["source"] === "string" ? d["source"] : typeof d["via"] === "string" ? `the publishers' own feeds: ${d["via"]}` : null);
  return s ?? "see the address: the answer as the desk read it";
};
const addressOf = (r: Read) => `${SITE}/api/feed?${new URLSearchParams({ src: r.src, ...r.params })}`;
const asked = (r: Read) => Object.entries(r.params).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(", ") || "none";

const STYLE = `body{font:15px/1.55 Georgia,"Times New Roman",serif;color:#100F0F;background:#FFFCF0;margin:0}
main{max-width:1060px;margin:0 auto;padding:44px 40px 80px}
.mono,code,th,td,.k{font-family:ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace}
header{border-top:6px solid #100F0F;border-bottom:1px solid #100F0F;padding:14px 0 18px;margin-bottom:26px}
.k{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#6F6E69}
h1{font:600 34px/1.15 Georgia,serif;margin:10px 0 8px}h2{font:600 19px Georgia,serif;margin:34px 0 10px;padding-top:12px;border-top:1px solid #CECDC3}h3{font:600 14px ui-monospace,monospace;margin:22px 0 6px}
dl{display:grid;grid-template-columns:170px 1fr;gap:4px 16px;margin:12px 0 0;font-size:13px}dt{color:#6F6E69}dd{margin:0}
ol,ul{padding-left:22px}li{margin:4px 0}
table{border-collapse:collapse;width:100%;font-size:11.5px;margin:6px 0 4px}th,td{border-bottom:1px solid #E6E4D9;padding:4px 6px;text-align:left;vertical-align:top}th{background:#F2F0E5;font-weight:600}
td{max-width:320px;overflow-wrap:anywhere}.note{font-size:12px;color:#6F6E69}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:10.5px;background:#F2F0E5;padding:12px}
footer{margin-top:40px;border-top:1px solid #100F0F;padding-top:10px;font-size:12px;color:#6F6E69}
@media print{main{padding:0}h2{break-after:avoid}table{break-inside:auto}tr{break-inside:avoid}details{display:none}}`;

function htmlTable(t: Table, cap = 400) {
  const head = `<tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>`;
  const body = t.rows.slice(0, cap).map((r) => `<tr>${t.columns.map((c) => `<td>${esc(r[c])}</td>`).join("")}</tr>`).join("");
  return `<table>${head}${body}</table>${t.total > cap ? `<p class="note">The first ${cap} of ${t.total} rows. Every row is in the raw data appendix and the JSON file.</p>` : ""}`;
}

export async function buildReport(o: { title: string; subject: string; reads: Read[]; brief?: Brief; page: string }) {
  const now = new Date();
  const raw = JSON.stringify(o.reads.map((r) => ({ address: addressOf(r), read: r.at, data: r.data })), null, 1);
  const hash = await sha256(raw);
  const ref = `BOS-${fileStamp(now)}-${hash.slice(0, 6).toUpperCase()}`;
  const tables = o.reads.flatMap((r) => tablesOf(r.data).map((t) => ({ ...t, from: r })));
  const auto = o.reads.map((r) => `${r.src}: read ${stamp(new Date(r.at))}; ${tablesOf(r.data).map((t) => `${t.total} ${t.name}`).join(", ") || "no rows"}.`);
  const findings = o.brief?.findings?.length ? o.brief.findings : auto;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(ref)} · ${esc(o.subject)}</title><style>${STYLE}</style></head><body><main>
<header><div class="k">Bosley · open-source intelligence report · ${esc(ref)}</div><h1>${esc(o.subject)}</h1>
<dl><dt>Desk</dt><dd>${esc(o.title)}</dd><dt>Compiled</dt><dd class="mono">${esc(stamp(now))}</dd><dt>Page</dt><dd class="mono">${esc(o.page)}</dd><dt>Prepared by</dt><dd>Bosley's desk, compiled automatically from public records. No person selected, edited or interpreted the data.</dd><dt>Handling</dt><dd>Open sources only. Free to share with attribution. Contains no personal data beyond names already on the public record.</dd></dl></header>
<h2>1. Key findings</h2><ol>${findings.map((f) => `<li>${esc(f)}</li>`).join("")}</ol>
<h2>2. Sources and collection</h2><table><tr><th>#</th><th>question</th><th>asked with</th><th>read at (UTC)</th><th>where it comes from</th></tr>${o.reads.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.src)}</td><td>${esc(asked(r))}</td><td>${esc(stamp(new Date(r.at)))}</td><td>${esc(sourceOf(r))}<br><span class="note">${esc(addressOf(r))}</span></td></tr>`).join("")}</table>
<p class="note">Each address answers the same question again, live, for anyone. Figures change as their sources do; this report holds them as they were at the times shown.</p>
<h2>3. Method and limits</h2><ul>${[...(o.brief?.limits ?? []), "Every figure is copied from the source named beside it, as it stood at the time read. Nothing was estimated, scored or adjusted by Bosley.", "A source that did not answer is absent, not zero. Absence in a public record is not evidence that something does not exist."].map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
<h2>4. Data</h2>${tables.length ? tables.map((t, i) => `<h3>4.${i + 1} ${esc(t.from.src)} · ${esc(t.name)} <span class="note">(${t.total} row${t.total === 1 ? "" : "s"})</span></h3>${htmlTable(t)}`).join("") : `<p>No tabular data was on screen.</p>`}
<h2>5. Integrity</h2><p class="mono" style="font-size:12px">SHA-256 of the raw data below: ${esc(hash)}</p><p class="note">Copy the raw data block into any SHA-256 tool to check this report has not been altered since it was compiled.</p>
<details><summary class="k">Appendix A · raw data as read</summary><pre>${esc(raw.length > 900_000 ? `${raw.slice(0, 900_000)}\n… cut at 900 kB; the JSON file holds it all` : raw)}</pre></details>
<footer>${esc(ref)} · compiled by ${esc(SITE)} · ${esc(stamp(now))}</footer></main></body></html>`;
  return { html, ref, raw, hash };
}

/* --------------------------------------------------------------- buttons */

const queriesOf = (client: QueryClient): Read[] =>
  client.getQueryCache().findAll({ queryKey: ["feed"], type: "active" })
    .map((q) => ({ key: q.queryKey as [string, string, string], env: q.state.data as { at?: string; data?: unknown } | undefined }))
    .filter((x) => x.env?.data !== undefined && x.key[1] !== "probe")
    .map((x) => ({ src: x.key[1], params: JSON.parse(x.key[2] || "{}") as Record<string, string>, at: x.env!.at ?? stamp(), data: x.env!.data }));

/** the desk-wide buttons: everything this desk has on screen, as a report or as raw data */
export function DeskExport({ client, title }: { client: QueryClient; title: string }) {
  const go = async (as: "report" | "json") => {
    const reads = queriesOf(client);
    if (!reads.length) return;
    const brief = briefs.get(window.location.pathname);
    const subject = brief?.subject ?? title;
    const name = `bosley-${slug(subject)}-${fileStamp()}`;
    if (as === "json") return save(`${name}.json`, "application/json", JSON.stringify({ subject, compiled: stamp(), page: window.location.href, reads: reads.map((r) => ({ address: addressOf(r), read: r.at, source: sourceOf(r), data: r.data })) }, null, 1));
    const { html } = await buildReport({ title, subject, reads, brief, page: window.location.href });
    save(`${name}.html`, "text/html", html);
  };
  return (
    <div className="desk-export" role="group" aria-label="save this desk">
      <button type="button" onClick={() => void go("report")} title="Everything on this desk as an intelligence report: findings, sources, method, limits, every row, and a fingerprint of the raw data"><FileText aria-hidden="true" /> Report</button>
      <button type="button" onClick={() => void go("json")} title="Everything on this desk as raw JSON, with the address and time of every read"><Download aria-hidden="true" /> Data</button>
    </div>
  );
}

/** plain text out of whatever a cell renders, for columns that give no value of their own */
export function nodeText(n: ReactNode): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(nodeText).filter(Boolean).join(" ");
  if (isValidElement<{ children?: ReactNode; title?: string }>(n)) return nodeText(n.props.children).replace(/\s+/g, " ").trim();
  return "";
}

/** one table's buttons: CSV, JSON, or a report of just this table */
export function TableExport({ name, rows, source }: { name: string; rows: () => Row[]; source?: string }) {
  const meta = () => [`${name}`, `compiled ${stamp()} from ${window.location.href}`, `source: ${source ?? "as named on the page"}`];
  const go = async (as: "csv" | "json" | "report") => {
    const list = rows();
    const columns: string[] = [];
    for (const r of list) for (const k of Object.keys(r)) if (!columns.includes(k)) columns.push(k);
    const file = `bosley-${slug(name)}-${fileStamp()}`;
    if (as === "csv") return save(`${file}.csv`, "text/csv;charset=utf-8", "﻿" + csv({ columns, rows: list }, meta()));
    if (as === "json") return save(`${file}.json`, "application/json", JSON.stringify({ table: name, compiled: stamp(), page: window.location.href, source: source ?? null, rows: list }, null, 1));
    const brief = briefs.get(window.location.pathname);
    const { html } = await buildReport({ title: document.title, subject: name, reads: [{ src: "table", params: {}, at: stamp(), data: { source: source ?? "as named on the page", rows: list } }], brief: brief ? { limits: brief.limits } : undefined, page: window.location.href });
    save(`${file}.html`, "text/html", html);
  };
  return (
    <div className="table-export" role="group" aria-label={`save ${name}`}>
      <span className="sr-only">save as</span>
      {(["csv", "json", "report"] as const).map((k) => <button key={k} type="button" onClick={() => void go(k)}>{k}</button>)}
    </div>
  );
}
