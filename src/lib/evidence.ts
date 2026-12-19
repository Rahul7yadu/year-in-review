import type { EvidenceCitation } from "./types";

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
