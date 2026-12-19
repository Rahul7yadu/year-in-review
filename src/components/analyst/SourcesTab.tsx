"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { Lock, Sparkles, Trash2, Unlock, Upload } from "lucide-react";
import { parseInputContent } from "@/lib/parser";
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

  async function handleLoadSample() {
    setIngesting(true);
    clearBanner();
    try {
      const res = await fetch("/api/sample", { method: "POST" });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to load sample year.");
      setRecords((prev) => [...data.records, ...prev]);
      showInfo(`Loaded ${data.records.length} sample entries (including 2 private records and a Jul–Aug gap).`);
    } catch {
      showError("Network error while loading sample year.");
    } finally {
      setIngesting(false);
    }
  }

  async function saveParsedRecords(items: ReturnType<typeof parseInputContent>["records"], warnings: string[]) {
    if (items.length === 0) {
      showError(warnings[0] || "No readable entries found.");
      return;
    }
    setIngesting(true);
    try {
      const res = await fetch("/api/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to save records.");
      setRecords((prev) => [...data.records, ...prev]);
      const warnSuffix = warnings.length > 0 ? ` (${warnings.join(" ")})` : "";
      showInfo(`Saved ${data.records.length} entries to your Source Library.${warnSuffix}`);
    } catch {
      showError("Network error while saving entries.");
    } finally {
      setIngesting(false);
    }
  }

  async function handlePasteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pasteText.trim()) return;
    clearBanner();
    const { records: parsed, warnings } = parseInputContent(pasteText, pasteSource || "Notes");
    await saveParsedRecords(parsed, warnings);
    setPasteText("");
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    clearBanner();
    try {
      const content = await file.text();
      const { records: parsed, warnings } = parseInputContent(content, file.name);
      await saveParsedRecords(parsed, warnings);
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
    } catch {
      showError("Network error deleting entry.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Ingest &amp; Privacy Tagging
            </h2>
            <p className="text-xs text-slate-500">
              Upload <code>.csv</code>, <code>.txt</code>, <code>.md</code>,{" "}
              <code>.json</code>, or <code>.ics</code> files, or paste notes directly.
            </p>
          </div>
          <button
            onClick={handleLoadSample}
            disabled={ingesting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Load Sample Year
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <form onSubmit={handlePasteSubmit} className="space-y-3">
            <input
              type="text"
              aria-label="Source label" value={pasteSource}
              onChange={(e) => setPasteSource(e.target.value)}
              placeholder="Source label (e.g., Journal Notes)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <textarea
              rows={4}
              aria-label="Notes to save" value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="2026-03-14 Shipped v2 early! Felt energized. Use [Private] or #private to auto-lock."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={ingesting || !pasteText.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Save Pasted Notes
            </button>
          </form>

          <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/30 focus-within:ring-2 focus-within:ring-indigo-500 transition">
            <Upload className="h-6 w-6 text-slate-400 mb-2" />
            <span className="text-sm font-medium text-slate-700">
              Upload a source file
            </span>
            <span className="text-xs text-slate-500 mt-1">
              CSV, TXT, MD, JSON, or ICS
            </span>
            <input
              type="file"
              accept=".csv,.txt,.md,.json,.ics"
              onChange={handleFileUpload}
              className="sr-only peer"
            />
          </label>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Source Library ({records.length})
          </h3>
          {records.length > 0 && (
            <button
              onClick={onAnalyze}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {analyzing ? "Analyzing..." : "Analyze My Year →"}
            </button>
          )}
        </div>

        {records.length === 0 ? (
          <div className="text-center py-10 text-xs text-slate-500">
            No entries yet. Click <strong>Load Sample Year</strong> above or paste your first note to get started.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {records.map((r) => (
              <div key={r.id} className="py-3 flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                      {r.date}
                    </span>
                    <span className="text-[11px] font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                      {r.source}
                    </span>
                    {r.isPrivate && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 bg-rose-50 px-2 py-0.5 rounded">
                        <Lock className="h-3 w-3" /> Private
                      </span>
                    )}
                    {r.tags.map((t) => (
                      <span key={t} className="text-[10px] text-slate-500">
                        #{t}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{r.text}</p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => togglePrivacy(r.id, r.isPrivate)}
                    title={r.isPrivate ? "Mark public" : "Mark private"}
                    aria-label={`${r.isPrivate ? "Mark public" : "Mark private"}: ${r.text.slice(0, 40)}`}
                    aria-pressed={r.isPrivate}
                    className={`p-1.5 rounded-lg border text-xs transition ${
                      r.isPrivate
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-slate-200 text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    {r.isPrivate ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    onClick={() => deleteRecord(r.id)}
                    title="Delete entry"
                    aria-label={`Delete entry: ${r.text.slice(0, 40)}`}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
