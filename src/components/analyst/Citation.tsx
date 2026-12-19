import type { EvidenceCitation, YearRecord } from "@/lib/types";

/** A quoted citation that expands to the full source entry. */
export function Citation({ citation, records }: { citation: EvidenceCitation; records: YearRecord[] }) {
  const record = records.find((r) => r.id === citation.recordId);
  return (
    <details className="border-l-2 border-line-strong pl-3 text-xs">
      <summary className="cursor-pointer list-none hover:text-ink">
        <q className="text-ink-2">{citation.quote}</q>
        <span className="figure ml-1.5 text-accent">
          {citation.source} · {citation.date}
        </span>
      </summary>
      <p className="mt-2 whitespace-pre-wrap rounded bg-sunken px-3 py-2 text-ink">
        {record ? record.text : "This entry is no longer in your Source Library."}
        {record?.isPrivate && <span className="ml-1.5 text-private">Private</span>}
      </p>
    </details>
  );
}
