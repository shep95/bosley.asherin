/**
 * Where one country's figure stands among every country that reports it:
 * its rank (1 = the largest), how many report it, and the world's median.
 * A number with its rank and the middle of the world beside it says whether
 * it is high, normal or low; the number alone does not.
 */
export interface Standing {
  rank: number;
  of: number;
  median: number;
}

export function standing<T>(rows: T[], value: (r: T) => number | null | undefined, isMe: (r: T) => boolean): Standing | null {
  const known = rows.map((r) => ({ r, v: value(r) })).filter((x): x is { r: T; v: number } => typeof x.v === "number" && Number.isFinite(x.v));
  const me = known.find((x) => isMe(x.r));
  if (!me || known.length < 3) return null;
  const sorted = known.map((x) => x.v).sort((a, b) => b - a);
  const rank = sorted.indexOf(me.v) + 1;
  const asc = [...sorted].reverse();
  const mid = (asc.length - 1) / 2;
  const median = (asc[Math.floor(mid)]! + asc[Math.ceil(mid)]!) / 2;
  return { rank, of: known.length, median };
}

/** "Country's", or "Countries'" for a name ending in s. */
export const possessive = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
