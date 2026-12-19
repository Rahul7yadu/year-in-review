import type { ConfidenceLevel, EvidenceCitation } from "./types";
import { monthOf } from "./coverage";

interface CitableRecord {
  id: string;
  date: string;
  source: string;
  text: string;
}

const MAX_QUOTE = 200;

/**
 * Keeps only citations that point at a real record.
 * `source` and `date` come from the record, not the model. A quote that is not
 * found verbatim in the record is replaced by the record's own text.
 *
 * @param citations Untrusted model output.
 * @param records The signed-in user's records.
 * @param limit Maximum citations to return.
 */
export function groundCitations(
  citations: unknown,
  records: CitableRecord[],
  limit: number
): EvidenceCitation[] {
  if (!Array.isArray(citations)) return [];
  const byId = new Map(records.map((r) => [r.id, r]));
  const grounded: EvidenceCitation[] = [];
  for (const c of citations as (Partial<EvidenceCitation> | null)[]) {
    const record = c?.recordId ? byId.get(c.recordId) : undefined;
    if (!record) continue;
    const quote = typeof c?.quote === "string" ? c.quote.trim() : "";
    grounded.push({
      recordId: record.id,
      quote: quote && record.text.includes(quote) ? quote : record.text.slice(0, MAX_QUOTE),
      source: record.source,
      date: record.date,
    });
    if (grounded.length === limit) break;
  }
  return grounded;
}

/**
 * Fail-closed privacy rule: an insight is shareable only if it has evidence and
 * every citation resolves to an existing non-private record. A private, deleted,
 * or unknown record excludes the whole insight.
 */
export function isInsightShareable(
  evidence: EvidenceCitation[] | null | undefined,
  publicRecordIds: ReadonlySet<string>
): boolean {
  if (!evidence?.length) return false;
  return evidence.every((e) => Boolean(e.recordId) && publicRecordIds.has(e.recordId!));
}

/**
 * Lowers confidence to `Low` when the data cannot support more, whatever the model claimed:
 * a single citation, or all citations inside one month holding fewer than 3 records.
 */
export function applyConfidenceFloor<
  T extends { confidence: ConfidenceLevel; evidence: EvidenceCitation[]; evidenceNote: string },
>(item: T, records: { date: string }[]): T {
  const months = new Set(item.evidence.map((e) => monthOf(e.date)));
  const [only] = months;
  const sparseMonth =
    months.size === 1 && only != null && records.filter((r) => monthOf(r.date) === only).length < 3;

  const reason =
    item.evidence.length < 2
      ? "Data check: only one record supports this."
      : sparseMonth
        ? "Data check: all evidence comes from one thinly recorded month."
        : null;
  if (!reason) return item;
  return {
    ...item,
    confidence: "Low",
    evidenceNote: item.evidenceNote.includes(reason)
      ? item.evidenceNote
      : `${item.evidenceNote} ${reason}`,
  };
}

/**
 * What the shareable story may be written from. A private insight also withholds
 * every record it cites, so the story cannot re-derive it from the raw entries.
 */
export function shareableScope<
  R extends { id: string; isPrivate: boolean },
  I extends { isPrivate?: boolean; evidence: EvidenceCitation[] },
>(records: R[], insights: I[]): { publicRecords: R[]; safeInsights: I[] } {
  const withheld = new Set(
    insights.filter((i) => i.isPrivate).flatMap((i) => i.evidence.map((e) => e.recordId))
  );
  const publicRecords = records.filter((r) => !r.isPrivate && !withheld.has(r.id));
  const ids = new Set(publicRecords.map((r) => r.id));
  const safeInsights = insights.filter((i) => !i.isPrivate && isInsightShareable(i.evidence, ids));
  return { publicRecords, safeInsights };
}
