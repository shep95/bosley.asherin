import { createHash } from "node:crypto";
import { COUNTRIES, placeName } from "../../desk/catalog";
import { infraMap } from "../../desk/server/infra";
import { govInfra, govSites, whales } from "../../desk/server/watch";
import { pulseCounts } from "../../desk/server/feed-sources";
import { elections } from "../../desk/server/people";
import { answerOf, safeUrl } from "./reader";

/**
 * The desk's own writers. Each is a program, not a person, and every note
 * says so. A note states only what a public record showed at the moment it
 * was written: figures, names, counts. It draws no conclusion about motive
 * and takes no side. Each writer keeps its own irregular hours, fixed by the
 * date alone, so the same day always has the same schedule and a note can
 * never be written twice.
 */
export const BEATS = [
  { id: "routes", about: "what a nation's sites stand on", min: 1, max: 3 },
  { id: "registry", about: "how government sites are set up", min: 1, max: 2 },
  { id: "ledger", about: "the largest wallets that do not sell", min: 0, max: 2 },
  { id: "quiet", about: "what the headlines are not naming", min: 0, max: 1 },
] as const;
export type Beat = (typeof BEATS)[number]["id"];
export const DESK_NAME = "bosley desk";

const sha = (s: string) => createHash("sha256").update(s).digest();
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** an id that sorts by the slot's time and is the same every time it is worked out */
export function slotId(at: number, seed: string): string {
  let t = at, time = "";
  for (let i = 0; i < 10; i++) { time = ALPHABET[t % 32] + time; t = Math.floor(t / 32); }
  const b = sha(seed);
  let rand = "";
  for (let i = 0; i < 16; i++) rand += ALPHABET[b[i]! % 32];
  return time + rand;
}
export interface Slot { beat: Beat; at: number; seed: string; id: string }
export function slotsFor(day: string): Slot[] {
  const start = Date.parse(`${day}T00:00:00Z`);
  const out: Slot[] = [];
  for (const b of BEATS) {
    const n = b.min + (sha(`${b.id}:${day}`)[0]! % (b.max - b.min + 1));
    for (let i = 0; i < n; i++) {
      const seed = `${b.id}:${day}:${i}`;
      const hb = sha(seed);
      const at = start + (((hb[0]! << 8) | hb[1]!) % 1440) * 60_000;
      out.push({ beat: b.id, at, seed, id: slotId(at, seed) });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
/** slots whose time has come in the last twelve hours and that nothing has been written for */
export function due(now: number, have: Set<string>): Slot[] {
  const day = (t: number) => new Date(t).toISOString().slice(0, 10);
  return [...slotsFor(day(now - 86_400_000)), ...slotsFor(day(now))].filter((s) => s.at <= now && s.at > now - 12 * 3_600_000 && !have.has(s.id));
}

const pick = <T,>(list: readonly T[], seed: string, salt = ""): T => list[sha(seed + salt).readUInt32BE(0) % list.length]!;
const money = (v: number) => (v >= 1e9 ? `$${(v / 1e9).toFixed(1)} billion` : `$${(v / 1e6).toFixed(0)} million`);
const whole = (v: number) => Math.round(v).toLocaleString("en-US");
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const sign = (sources: string) => `Sources: ${sources}.\n\nWritten automatically by Bosley's desk from public records at ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC. No person wrote or edited it. It states what the records showed at that moment and nothing more.`;

export interface Note { title: string; text: string }

async function routes(seed: string): Promise<Note | null> {
  for (const salt of ["", "b"]) {
    const c = pick(COUNTRIES, seed, salt);
    const m = await infraMap(c.iso2).catch(() => null);
    if (!m || m.counts.placed < 4) continue;
    const node = new Map(m.nodes.map((n) => [n.id, n]));
    const hosted = m.edges.filter((e) => e.kind === "hosted on");
    const tally = new Map<string, number>();
    for (const e of hosted) tally.set(e.to, (tally.get(e.to) ?? 0) + 1);
    const top = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, n]) => `${node.get(id)?.label ?? id} (registered in ${placeName(node.get(id)?.country ?? "XX")}, ${n} site${n === 1 ? "" : "s"})`);
    const spine = m.nodes.filter((n) => n.backbone);
    const owned = m.edges.filter((e) => e.kind === "owned by" && !e.from.startsWith("own:")).slice(0, 5).map((e) => `${node.get(e.from)?.label} is owned or part-owned by ${node.get(e.to)?.label}${node.get(e.to)?.country ? ` (${placeName(node.get(e.to)!.country!)})` : ""}`);
    const title = pick([
      `${c.name}: ${m.counts.abroad} of ${m.counts.placed} mapped sites sit on networks registered abroad`,
      `Where ${c.name}'s government and best-known companies sit online`,
      `Who carries ${c.name} online, link by link`,
    ], seed, "t");
    const text = [
      `This desk followed ${m.counts.placed} of ${c.name}'s sites to the networks that host them: ${m.counts.gov} government sites seen in public scans this month and ${m.counts.companies} of the country's most widely documented companies. ${m.counts.abroad} of the ${m.counts.placed} answer from networks registered outside ${c.name}.`,
      `The networks carrying the most of them: ${list(top)}.`,
      spine.length ? `Followed upstream, those networks reach the rest of the internet through ${list(spine.map((n) => `${n.label} (${placeName(n.country ?? "XX")})`))}. These are backbones: networks that pay no one to carry their traffic.` : "",
      owned.length ? `On ownership, the public record says: ${owned.join("; ")}.` : "",
      `What this does and does not show: "registered in" is where a network's number is registered, not where every machine sits, so a network registered abroad can still serve from inside the country. The sample is the ten government sites most recently scanned and the ten best-documented companies, not every site. The full map, with every link, is on the Infra desk.`,
      sign(m.source),
    ].filter(Boolean).join("\n\n");
    return { title, text };
  }
  return null;
}

async function registry(seed: string): Promise<Note | null> {
  for (const salt of ["", "b", "c"]) {
    const c = pick(COUNTRIES, seed, salt);
    const s = await govSites(c.iso2).catch(() => null);
    const hosts = (s?.hosts ?? []).filter((h) => !/^(mta-sts|autodiscover|mail|webmail|smtp)\./.test(h.host)).slice(0, 5);
    if (hosts.length < 3) continue;
    const read = (await Promise.all(hosts.map(async (h) => ({ host: h.host, x: await govInfra(h.host, async (u) => { const ok = safeUrl(u); if (!ok) throw new Error("address"); return answerOf(ok); }).catch(() => null) })))).filter((r) => r.x);
    if (read.length < 3) continue;
    const noRule = read.filter((r) => !r.x!.dmarc).map((r) => r.host);
    const weakRule = read.filter((r) => r.x!.dmarc?.policy === "none").map((r) => r.host);
    const answered = read.filter((r) => "status" in r.x!.door && r.x!.door.status < 400);
    const noHsts = answered.filter((r) => "protections" in r.x!.door && !r.x!.door.protections["strict-transport-security"]).map((r) => r.host);
    const abroad = read.filter((r) => r.x!.network?.country && r.x!.network.country !== c.iso2);
    const lines = read.map((r) => `${r.host}: on ${r.x!.network?.name ?? "a network the record does not name"}${r.x!.network?.country ? ` (${placeName(r.x!.network.country)})` : ""}; mail handled by ${r.x!.mail?.hosts[0] ?? "no mail server on record"}; forged-mail rule ${r.x!.dmarc?.policy ?? "not set"}.`);
    const title = pick([
      `${c.name}: how ${read.length} government sites are set up, from the public record`,
      `${read.length} of ${c.name}'s government sites, read from DNS and the routing table`,
      `What ${c.name}'s government sites tell anyone who asks`,
    ], seed, "t");
    const text = [
      `This desk read the public records for ${read.length} government sites under .${s!.suffix}, the ones most recently seen in public scans. Nothing was probed: these are the answers any computer gets from DNS, the routing table and one ordinary page request.`,
      lines.join("\n"),
      [
        `${abroad.length} of the ${read.length} sit on networks registered outside ${c.name}.`,
        noRule.length ? `${noRule.length} publish no rule telling mail services what to do with forged mail in their name (${list(noRule)}).` : "",
        weakRule.length ? `${weakRule.length} publish a rule that only asks for reports and stops nothing (${list(weakRule)}).` : "",
        answered.length ? `Of the ${answered.length} that answered a page request, ${noHsts.length} did not tell browsers to insist on an encrypted connection${noHsts.length ? ` (${list(noHsts)})` : ""}.` : "",
      ].filter(Boolean).join(" "),
      `These are settings, not incidents: none of this says a site has been attacked or misused. Sites nobody has scanned this month are not in the sample. Each site's full record is on the Gov sites desk.`,
      sign(read[0]!.x!.source),
    ].join("\n\n");
    return { title, text };
  }
  return null;
}

async function ledger(seed: string): Promise<Note | null> {
  const w = await whales().catch(() => null);
  if (!w) return null;
  const btc = w.wallets.filter((x) => x.chain === "BTC");
  const still = btc.filter((x) => x.habit === "never sent");
  if (!still.length) return null;
  const coins = still.reduce((s, x) => s + x.balance, 0);
  const moving = w.wallets.filter((x) => x.moving);
  const big = [...still].sort((a, b) => b.balance - a.balance).slice(0, 4).map((x) => `${x.who ?? "a wallet with no known owner"} (${whole(x.balance)} BTC, ${x.note})`);
  const title = pick([
    `${still.length} of the largest Bitcoin wallets have never sent a coin: ${whole(coins)} BTC between them`,
    `The wallets that do not sell: ${whole(coins)} BTC that has never moved`,
    `${money(coins * w.prices.BTC)} in Bitcoin, sitting in wallets that have never spent`,
  ], seed, "t");
  const text = [
    `Of the ${btc.length} large Bitcoin wallets this desk watches, ${still.length} have never sent a single coin out. Together they hold ${whole(coins)} BTC, worth ${money(coins * w.prices.BTC)} at $${whole(w.prices.BTC)} a coin.`,
    `The largest of them: ${list(big)}.`,
    moving.length ? `At the moment of writing, ${list(moving.map((x) => x.who ?? x.address))} ${moving.length === 1 ? "has" : "have"} a send waiting to confirm.` : `At the moment of writing, none of the watched wallets has a send waiting to confirm.`,
    `What this does and does not show: a wallet that never sends may be lost, seized, held in reserve or simply left alone, and the chain does not say which. The watch list is kept by hand, so it is not every large wallet. Every balance and count is read from the chain itself, on the Crypto desk.`,
    sign(w.source),
  ].join("\n\n");
  return { title, text };
}

async function quiet(seed: string): Promise<Note | null> {
  const [p, e] = await Promise.all([pulseCounts().catch(() => null), elections().catch(() => null)]);
  if (!p || p.countries.length < 5 || p.read < 20) return null;
  const mentions = p.countries.reduce((s, c) => s + c.count, 0);
  const top = p.countries.slice(0, 3);
  const share = Math.round((top.reduce((s, c) => s + c.count, 0) / mentions) * 100);
  const named = new Set(p.countries.map((c) => c.iso2));
  const soon = ((e?.elections ?? []) as { iso2?: string | null; date?: string | null }[])
    .filter((x) => x.iso2 && x.date && Date.parse(x.date) > Date.now() && Date.parse(x.date) < Date.now() + 21 * 86_400_000 && !named.has(x.iso2))
    .filter((x, i, a) => a.findIndex((y) => y.iso2 === x.iso2) === i).slice(0, 6);
  const title = pick([
    `${share}% of today's country mentions went to ${list(top.map((c) => placeName(c.iso2)))}`,
    `What ${p.read} fresh headlines named, and what they did not`,
  ], seed, "t");
  const text = [
    `This desk read ${p.read} fresh headlines from ${p.outlets} newsrooms across every continent and counted each country they named. ${list(top.map((c) => `${placeName(c.iso2)} (${c.count})`))} took ${share}% of all the mentions.`,
    soon.length ? `Holding a national vote within three weeks, and not among the countries those headlines named most: ${list(soon.map((x) => `${placeName(x.iso2!)} (${x.date})`))}.` : `Every country holding a national vote in the next three weeks was among those the headlines named.`,
    `What this does and does not show: it is a count of headlines, not a judgement of what matters, and a country missing from today's front pages may be covered well by its own press. The live count is on the Overview desk and the calendar on the Elections desk.`,
    sign("the newsrooms' own feeds, read by this desk; Wikipedia's national electoral calendars"),
  ].join("\n\n");
  return { title, text };
}

const WRITERS: Record<Beat, (seed: string) => Promise<Note | null>> = { routes, registry, ledger, quiet };
export const compose = (slot: Slot) => WRITERS[slot.beat](slot.seed);
