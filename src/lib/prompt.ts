import { monthOf } from "./coverage";

/** Roughly 60k tokens of record text. */
const MAX_PROMPT_CHARS = 240_000;
const MIN_TEXT = 200;

/**
 * Keeps record payloads within the prompt budget. Long entries are shortened first,
 * then entries are dropped evenly across months so no month disappears.
 * Record ids are preserved, so citations still resolve.
 */
export function fitRecords<T extends { date: string; text: string }>(
  records: T[],
  maxChars = MAX_PROMPT_CHARS
): T[] {
  const size = (rs: T[]) => rs.reduce((n, r) => n + JSON.stringify(r).length, 0);
  if (size(records) <= maxChars) return records;

  const short = records.map((r) => (r.text.length > MIN_TEXT ? { ...r, text: r.text.slice(0, MIN_TEXT) } : r));
  const total = size(short);
  if (total <= maxChars) return short;

  const months = new Map<string, T[]>();
  for (const r of short) {
    const key = monthOf(r.date) ?? "Undated";
    months.set(key, [...(months.get(key) ?? []), r]);
  }
  const share = maxChars / total;
  return [...months.values()].flatMap((group) => {
    const keep = Math.max(1, Math.floor(group.length * share));
    return Array.from({ length: keep }, (_, i) => group[Math.floor((i * group.length) / keep)]);
  });
}

/** Extra instruction when the user has switched to the Team lens (stored in a cookie). */
export function lensNote(req: Request): string {
  return /(?:^|; )yir_lens=team(?:;|$)/.test(req.headers.get("cookie") ?? "")
    ? "\nThe records describe a TEAM's year. Write about the team, its projects, and ways of working; do not address a single person or assign blame to individuals."
    : "";
}
