"use client";

import { useState } from "react";
import { Button, Card, Field, SectionTitle, Select } from "@/components/ui";
import { csvHeaders, parseInputContent, type CsvMapping, type ParsedRecordInput } from "@/lib/parser";

export interface ImportDraft {
  content: string;
  name: string;
}

/** Shows what was read from a paste or file before anything is saved. */
export function ImportPreview({
  draft,
  saving,
  onConfirm,
  onCancel,
}: {
  draft: ImportDraft;
  saving: boolean;
  onConfirm: (items: ParsedRecordInput[], warnings: string[]) => void;
  onCancel: () => void;
}) {
  const isCsv = draft.name.toLowerCase().endsWith(".csv");
  const [mapping, setMapping] = useState<CsvMapping>({});
  const [{ records, warnings }, setParsed] = useState(() => parseInputContent(draft.content, draft.name));
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());

  function remap(next: CsvMapping) {
    setMapping(next);
    setParsed(parseInputContent(draft.content, draft.name, next));
    setSkipped(new Set());
  }

  const chosen = records.filter((_, i) => !skipped.has(i));
  const undated = chosen.filter((r) => r.date === "Undated").length;

  return (
    <Card className="space-y-4 p-5">
      <SectionTitle count={chosen.length}>Check before saving</SectionTitle>
      <p className="text-xs text-muted">
        {undated} undated · {chosen.filter((r) => r.isPrivate).length} private
        {warnings.length > 0 && ` · ${warnings.join(" ")}`}
      </p>

      {isCsv && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(["date", "text"] as const).map((key) => (
            <Field key={key} id={`map-${key}`} label={`${key === "date" ? "Date" : "Text"} column`}>
              <Select
                id={`map-${key}`}
                value={mapping[key] ?? ""}
                onChange={(e) => remap({ ...mapping, [key]: e.target.value === "" ? undefined : Number(e.target.value) })}
              >
                <option value="">Detect automatically</option>
                {csvHeaders(draft.content).map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Column ${i + 1}`}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
        </div>
      )}

      <ul className="max-h-80 divide-y divide-line overflow-y-auto">
        {records.map((r, i) => (
          <li key={i} className="flex items-start gap-3 py-2 text-sm">
            <input
              type="checkbox"
              aria-label={`Include: ${r.text.slice(0, 40)}`}
              checked={!skipped.has(i)}
              onChange={() => {
                const next = new Set(skipped);
                if (!next.delete(i)) next.add(i);
                setSkipped(next);
              }}
              className="mt-1 accent-success"
            />
            <span className="figure w-20 shrink-0 text-xs text-muted">{r.date}</span>
            <span className="min-w-0 flex-1 text-ink">{r.text}</span>
            <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
              <input
                type="checkbox"
                checked={r.isPrivate}
                onChange={(e) =>
                  setParsed({
                    warnings,
                    records: records.map((item, j) => (j === i ? { ...item, isPrivate: e.target.checked } : item)),
                  })
                }
                className="accent-private"
              />
              Private
            </label>
          </li>
        ))}
      </ul>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" size="sm" loading={saving} disabled={chosen.length === 0} onClick={() => onConfirm(chosen, warnings)}>
          Save {chosen.length} entries
        </Button>
      </div>
    </Card>
  );
}
