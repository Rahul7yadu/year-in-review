"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, FlaskConical, Lock, Trash2, Unlock, Upload } from "lucide-react";
import { Badge, Button, Card, cn, EmptyState, Field, Input, PageHeader, SectionTitle, Skeleton, Textarea } from "@/components/ui";
import type { ParsedRecordInput } from "@/lib/parser";
import { ImportPreview, type ImportDraft } from "./ImportPreview";
import type { YearRecord } from "@/lib/types";
import type { Notify } from "./shared";

interface SourcesTabProps extends Notify {
  records: YearRecord[];
  setRecords: Dispatch<SetStateAction<YearRecord[]>>;
  analyzing: boolean;
  onAnalyze: () => void;
  hasStory: boolean;
  onStoryDiscarded: () => void;
}

/** Step 1: ingest entries, lock private ones, delete entries. */
export function SourcesTab({
  records,
  setRecords,
  analyzing,
  onAnalyze,
  hasStory,
  onStoryDiscarded,
  showError,
  showInfo,
  clearBanner,
}: SourcesTabProps) {
  const [pasteSource, setPasteSource] = useState("Journal Notes");
  const [pasteText, setPasteText] = useState("");
  const [ingesting, setIngesting] = useState(false);
  const [draft, setDraft] = useState<(ImportDraft & { key: number }) | null>(null);

  const insightsLabel = analyzing ? "Analyzing" : "Analyze my year";

  async function handleLoadSample() {
    setIngesting(true);
    clearBanner();
    try {
      const res = await fetch("/api/sample", { method: "POST" });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to load sample year.");
      setRecords((prev) => [...data.records, ...prev]);
      showInfo(`Loaded ${data.records.length} sample entries (including 2 private records and a Jul–Aug gap).`);
      return true;
    } catch {
      showError("Network error while loading sample year.");
    } finally {
      setIngesting(false);
    }
  }

  async function handleRunDemo() {
    if (await handleLoadSample()) onAnalyze();
  }

  async function saveParsedRecords(items: ParsedRecordInput[], warnings: string[]) {
    setIngesting(true);
    clearBanner();
    try {
      // The API accepts 500 entries per request.
      for (let i = 0; i < items.length; i += 500) {
        const res = await fetch("/api/records", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: items.slice(i, i + 500) }),
        });
        const data = await res.json();
        if (!res.ok) return showError(data.error || "Failed to save records.");
        setRecords((prev) => [...data.records, ...prev]);
      }
      const warnSuffix = warnings.length > 0 ? ` (${warnings.join(" ")})` : "";
      showInfo(`Saved ${items.length} entries to your Source Library.${warnSuffix}`);
      setDraft(null);
      setPasteText("");
    } catch {
      showError("Network error while saving entries.");
    } finally {
      setIngesting(false);
    }
  }

  function handlePasteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pasteText.trim()) return;
    clearBanner();
    setDraft({ key: Date.now(), content: pasteText, name: pasteSource || "Notes" });
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    clearBanner();
    try {
      setDraft({ key: Date.now(), content: await file.text(), name: file.name });
    } catch {
      showError("Could not read the selected file.");
    } finally {
      e.target.value = "";
    }
  }

  async function togglePrivacy(id: string, current: boolean) {
    try {
      const res = await fetch(`/api/records/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPrivate: !current }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to update privacy flag.");
      setRecords((prev) => prev.map((r) => (r.id === id ? data.record : r)));
      if (data.record.isPrivate && hasStory) {
        onStoryDiscarded();
        showInfo("Entry locked. The saved story was discarded; generate a new one.");
      }
    } catch {
      showError("Network error updating privacy flag.");
    }
  }

  async function deleteRecord(id: string) {
    try {
      const res = await fetch(`/api/records/${id}`, { method: "DELETE" });
      if (!res.ok) return showError("Failed to delete entry.");
      setRecords((prev) => prev.filter((r) => r.id !== id));
      if (hasStory) {
        onStoryDiscarded();
        showInfo("Entry deleted. The saved story was discarded; generate a new one.");
      }
    } catch {
      showError("Network error deleting entry.");
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Step 1"
        title="Gather your year"
        description={
          <>
            Upload <code>.csv</code>, <code>.txt</code>, <code>.md</code>, <code>.json</code>, or <code>.ics</code>, or
            paste notes. Tag anything <code>#private</code> to keep it out of the story.
          </>
        }
        actions={
          <Button variant="secondary" onClick={handleLoadSample} loading={ingesting && records.length === 0}>
            <FlaskConical />
            Load sample year
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <form onSubmit={handlePasteSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
              <Field id="paste-source" label="Source">
                <Input
                  id="paste-source"
                  value={pasteSource}
                  onChange={(e) => setPasteSource(e.target.value)}
                  placeholder="Journal Notes"
                />
              </Field>
            </div>
            <Field id="paste-text" label="Notes">
              <Textarea
                id="paste-text"
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="2026-03-14 Shipped v2 early. Felt energized. #private"
              />
            </Field>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted">One entry per line. Dates are detected automatically.</p>
              <Button type="submit" variant="primary" size="sm" disabled={!pasteText.trim()}>
                Preview notes
              </Button>
            </div>
          </form>
        </Card>

        <label
          className={cn(
            "group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line-strong p-6 text-center",
            "transition-colors duration-base ease-out hover:border-accent/60 hover:bg-accent/[0.03]",
            "focus-within:ring-2 focus-within:ring-accent/60 focus-within:ring-offset-2 focus-within:ring-offset-bg"
          )}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-muted transition-transform duration-base ease-out group-hover:-translate-y-0.5 group-hover:text-accent">
            <Upload className="h-4 w-4" />
          </span>
          <span>
            <span className="block text-sm font-medium text-ink">Drop in a file</span>
            <span className="figure mt-1 block text-xs text-muted">csv · txt · md · json · ics</span>
          </span>
          <input type="file" accept=".csv,.txt,.md,.json,.ics" onChange={handleFileUpload} className="sr-only" />
        </label>
      </div>

      {draft && (
        <ImportPreview key={draft.key} draft={draft} saving={ingesting} onConfirm={saveParsedRecords} onCancel={() => setDraft(null)} />
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <SectionTitle count={records.length}>Source library</SectionTitle>
          {records.length > 0 && (
            <Button variant="primary" size="sm" onClick={onAnalyze} loading={analyzing}>
              {insightsLabel}
              <ArrowRight />
            </Button>
          )}
        </div>

        {records.length === 0 ? (
          ingesting ? (
            <Card className="divide-y divide-line">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="space-y-2.5 px-5 py-4">
                  <Skeleton className="w-40" />
                  <Skeleton className="w-4/5" />
                </div>
              ))}
            </Card>
          ) : (
            <EmptyState
              title="Nothing here yet"
              body="Paste a few notes, drop in a file, or run the demo: it loads a sample year and analyzes it."
              action={
                <Button variant="primary" size="sm" onClick={handleRunDemo}>
                  Run the demo
                </Button>
              }
            />
          )
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            <AnimatePresence initial={false}>
              {records.map((r) => (
                <motion.div
                  key={r.id}
                  layout="position"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                >
                  <div
                    className={cn(
                      "group flex items-start gap-4 px-5 py-3.5 transition-colors duration-fast hover:bg-sunken/50",
                      r.isPrivate && "bg-private/[0.03]"
                    )}
                  >
                    <span className="figure w-20 shrink-0 pt-0.5 text-xs text-muted">{r.date}</span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-sm leading-relaxed text-ink">{r.text}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge>{r.source}</Badge>
                        {r.isPrivate && (
                          <Badge tone="private">
                            <Lock /> Private
                          </Badge>
                        )}
                        {r.tags.map((t) => (
                          <span key={t} className="figure text-xs text-muted">
                            #{t}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity duration-fast group-hover:opacity-100 group-focus-within:opacity-100">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => togglePrivacy(r.id, r.isPrivate)}
                        title={r.isPrivate ? "Mark public" : "Mark private"}
                        aria-label={`${r.isPrivate ? "Mark public" : "Mark private"}: ${r.text.slice(0, 40)}`}
                        aria-pressed={r.isPrivate}
                        className={cn(r.isPrivate && "text-private hover:text-private")}
                      >
                        {r.isPrivate ? <Lock /> : <Unlock />}
                      </Button>
                      <Button
                        size="icon"
                        variant="danger"
                        onClick={() => deleteRecord(r.id)}
                        title="Delete entry"
                        aria-label={`Delete entry: ${r.text.slice(0, 40)}`}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </Card>
        )}
      </section>
    </div>
  );
}
