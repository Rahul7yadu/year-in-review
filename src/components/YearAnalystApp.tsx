"use client";

import { useState, useMemo, useEffect } from "react";
import {
  FileText,
  Sparkles,
  MessageSquare,
  Target,
  BookOpen,
  Lock,
  Unlock,
  Trash2,
  Upload,
  LogOut,
  AlertCircle,
  Copy,
  Printer,
  Check,
  RefreshCw,
  Send,
  ShieldCheck,
  Database,
} from "lucide-react";
import type {
  WorkspaceState,
  InsightItem,
  InsightCategory,
  PlanTheme,
  QuarterlyCommitment,
} from "@/lib/types";
import { parseInputContent } from "@/lib/parser";

const MODEL_OPTIONS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite" },
  { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash" },
  { id: "gemini-3.5-pro", label: "Gemini 3.5 Pro" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Legacy)" },
] as const;

const MODEL_STORAGE_KEY = "yir_selected_model";

type TabId = "sources" | "insights" | "chat" | "plan" | "story";

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "sources", label: "1. Sources", icon: FileText },
  { id: "insights", label: "2. Insights", icon: Sparkles },
  { id: "chat", label: "3. Ask & Challenge", icon: MessageSquare },
  { id: "plan", label: "4. Next-Year Plan", icon: Target },
  { id: "story", label: "5. Shareable Story", icon: BookOpen },
];

const STARTER_CHIPS = [
  "Which months drained me most, and why?",
  "Where did I spend time vs. what mattered?",
  "What am I overlooking?",
];

const CATEGORY_META: Record<InsightCategory, { label: string; color: string }> = {
  pattern: { label: "Patterns", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  turning_point: { label: "Turning Points", color: "bg-amber-50 text-amber-700 border-amber-200" },
  blind_spot: { label: "Blind Spots", color: "bg-rose-50 text-rose-700 border-rose-200" },
};

const CONFIDENCE_STYLE: Record<string, string> = {
  High: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Medium: "bg-amber-50 text-amber-700 border-amber-200",
  Low: "bg-slate-100 text-slate-600 border-slate-300",
};

interface YearAnalystAppProps {
  initialState: WorkspaceState;
  onLogout: () => void;
}

export function YearAnalystApp({ initialState, onLogout }: YearAnalystAppProps) {
  const [tab, setTab] = useState<TabId>("sources");
  const [records, setRecords] = useState(initialState.records);
  const [insights, setInsights] = useState(initialState.insights);
  const [messages, setMessages] = useState(initialState.messages);
  const [plan, setPlan] = useState(initialState.plan);
  const [story, setStory] = useState(initialState.story);
  const [banner, setBanner] = useState<{ type: "error" | "info"; text: string } | null>(null);

  // Step 1: Ingest state
  const [pasteSource, setPasteSource] = useState("Journal Notes");
  const [pasteText, setPasteText] = useState("");
  const [ingesting, setIngesting] = useState(false);

  // Step 2: Analyze & Challenge state
  const [analyzing, setAnalyzing] = useState(false);
  const [challengingId, setChallengingId] = useState<string | null>(null);
  const [challengeText, setChallengeText] = useState("");
  const [challengeBusy, setChallengeBusy] = useState(false);

  // Step 3: Chat state
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);

  // Step 4: Plan state
  const [planBusy, setPlanBusy] = useState(false);
  const [planSaving, setPlanSaving] = useState(false);

  // Step 5: Story state
  const [storyBusy, setStoryBusy] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  // Model selector state (persisted in localStorage)
  const [selectedModel, setSelectedModel] = useState<string>("gemini-3.5-flash-lite");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MODEL_STORAGE_KEY);
      if (saved && MODEL_OPTIONS.some((m) => m.id === saved)) {
        setSelectedModel(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function handleModelChange(nextModel: string) {
    setSelectedModel(nextModel);
    try {
      window.localStorage.setItem(MODEL_STORAGE_KEY, nextModel);
    } catch {
      // ignore storage errors
    }
  }

  const privateCount = useMemo(() => records.filter((r) => r.isPrivate).length, [records]);
  const privateIds = useMemo(
    () => new Set(records.filter((r) => r.isPrivate).map((r) => r.id)),
    [records]
  );
  const previewExcludedInsights = useMemo(
    () =>
      insights.filter((ins) =>
        ins.evidence.some((ev) => ev.recordId && privateIds.has(ev.recordId))
      ).length,
    [insights, privateIds]
  );

  // Monthly activity bar chart data
  const monthlyData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of records) {
      const key =
        r.date && r.date !== "Undated" && /^\d{4}-\d{2}/.test(r.date)
          ? r.date.slice(0, 7)
          : "Undated";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => {
      if (a[0] === "Undated") return 1;
      if (b[0] === "Undated") return -1;
      return a[0].localeCompare(b[0]);
    });
    const max = Math.max(1, ...sorted.map(([, c]) => c));
    return sorted.map(([month, count]) => ({ month, count, pct: Math.round((count / max) * 100) }));
  }, [records]);

  function showError(text: string) {
    setBanner({ type: "error", text });
  }
  function showInfo(text: string) {
    setBanner({ type: "info", text });
  }

  async function handleLoadSample() {
    setIngesting(true);
    setBanner(null);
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
    setBanner(null);
    const { records: parsed, warnings } = parseInputContent(pasteText, pasteSource || "Notes");
    await saveParsedRecords(parsed, warnings);
    setPasteText("");
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBanner(null);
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

  async function handleAnalyze() {
    setAnalyzing(true);
    setBanner(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Analysis failed.");
      setInsights(data.insights);
      setTab("insights");
      showInfo(`Generated ${data.insights.length} evidence-backed insights.`);
    } catch {
      showError("Network error during analysis.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleChallengeSubmit(id: string) {
    if (!challengeText.trim()) return;
    setChallengeBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/insights/${id}/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback: challengeText, model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to refine insight.");
      setInsights((prev) => prev.map((i) => (i.id === id ? data.insight : i)));
      setChallengingId(null);
      setChallengeText("");
      showInfo("Insight revised based on your feedback. Regenerate your Plan or Story to reflect the update.");
    } catch {
      showError("Network error refining insight.");
    } finally {
      setChallengeBusy(false);
    }
  }

  async function handleSendChat(question: string) {
    const q = question.trim();
    if (!q) return;
    setChatBusy(true);
    setBanner(null);
    setChatInput("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q, model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Chat request failed.");
      setMessages((prev) => [...prev, ...data.messages]);
    } catch {
      showError("Network error during chat.");
    } finally {
      setChatBusy(false);
    }
  }

  async function handleGeneratePlan() {
    setPlanBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to generate plan.");
      setPlan(data.plan);
      showInfo("Generated your Next-Year Plan from current insights.");
    } catch {
      showError("Network error generating plan.");
    } finally {
      setPlanBusy(false);
    }
  }

  async function handleSavePlan(nextThemes: PlanTheme[], nextCommitments: QuarterlyCommitment[]) {
    setPlanSaving(true);
    try {
      const res = await fetch("/api/plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themes: nextThemes, commitments: nextCommitments }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to save plan edits.");
      setPlan(data.plan);
      showInfo("Plan changes saved to NeonDB.");
    } catch {
      showError("Network error saving plan.");
    } finally {
      setPlanSaving(false);
    }
  }

  async function handleGenerateStory() {
    setStoryBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to generate story.");
      setStory(data.story);
      showInfo(
        `Story generated. Excluded ${data.story.excludedPrivateRecords} private entries and ${data.story.excludedPrivateInsights} private/mixed insights.`
      );
    } catch {
      showError("Network error generating story.");
    } finally {
      setStoryBusy(false);
    }
  }

  function copyStoryMarkdown() {
    if (!story) return;
    const md = [
      `# ${story.headline}`,
      `_${story.subtitle}_`,
      "",
      ...story.chapters.flatMap((c) => [
        `## ${c.title}`,
        c.body,
        c.highlight ? `> ${c.highlight}` : "",
        "",
      ]),
      "## Turning Points",
      ...story.turningPoints.map((t) => `- ${t}`),
      "",
      "## Lessons Learned",
      ...story.lessonsLearned.map((l) => `- ${l}`),
      "",
      "## Outlook for Next Year",
      story.outlook,
    ]
      .filter((line) => line !== "")
      .join("\n");

    navigator.clipboard.writeText(md);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 2000);
  }

  async function handleLogoutClick() {
    await fetch("/api/auth/logout", { method: "POST" });
    onLogout();
  }

  function insightTitleById(id: string): string {
    return insights.find((i) => i.id === id)?.title || "Insight";
  }

  const groupedInsights: Record<InsightCategory, InsightItem[]> = {
    pattern: insights.filter((i) => i.category === "pattern"),
    turning_point: insights.filter((i) => i.category === "turning_point"),
    blind_spot: insights.filter((i) => i.category === "blind_spot"),
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 no-print">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-slate-900 leading-tight">
                Year-in-Review Analyst
              </h1>
              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                <Database className="h-3 w-3" />
                {initialState.user.name} ({initialState.user.email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value)}
              aria-label="Gemini model"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
              <span>{records.length} entries</span>
              <span className="text-slate-300">·</span>
              <span className="text-rose-600">{privateCount} private</span>
              <span className="text-slate-300">·</span>
              <span className="text-indigo-600">{insights.length} insights</span>
            </span>
            <button
              onClick={handleLogoutClick}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>

        {/* 5-step Navigation */}
        <nav className="max-w-6xl mx-auto px-4 flex gap-1 overflow-x-auto pb-2">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                tab === id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        {!initialState.envStatus.hasGeminiKey && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 no-print">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              <strong>GEMINI_API_KEY is missing.</strong> Add it to <code>.env.local</code> and
              restart the server to enable AI analysis, chat, insight revision, planning, and story
              generation.
            </span>
          </div>
        )}

        {banner && (
          <div
            className={`flex items-start justify-between gap-2 rounded-xl border px-4 py-3 text-xs no-print ${
              banner.type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="font-semibold opacity-70 hover:opacity-100">
              ×
            </button>
          </div>
        )}

        {/* TAB 1: SOURCES */}
        {tab === "sources" && (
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
                    value={pasteSource}
                    onChange={(e) => setPasteSource(e.target.value)}
                    placeholder="Source label (e.g., Journal Notes)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <textarea
                    rows={4}
                    value={pasteText}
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

                <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/30 transition">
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
                    className="sr-only"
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
                    onClick={handleAnalyze}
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
        )}

        {/* TAB 2: INSIGHTS */}
        {tab === "insights" && (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Evidence-Backed Insights
                </h2>
                <p className="text-xs text-slate-500">
                  Every card includes confidence, exact citations, and an honesty note when data is thin.
                </p>
              </div>
              <button
                onClick={handleAnalyze}
                disabled={analyzing || records.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${analyzing ? "animate-spin" : ""}`} />
                {analyzing ? "Synthesizing..." : insights.length ? "Re-analyze Year" : "Analyze My Year"}
              </button>
            </div>

            {monthlyData.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <h3 className="text-xs font-semibold text-slate-700 mb-3">
                  Monthly Entry Activity
                </h3>
                <div className="flex items-end gap-2 h-28">
                  {monthlyData.map((d) => (
                    <div key={d.month} className="flex-1 flex flex-col items-center gap-1">
                      <span className="text-[10px] font-medium text-slate-500">{d.count}</span>
                      <div className="w-full bg-slate-100 rounded-t-md h-20 flex items-end overflow-hidden">
                        <div
                          className="w-full bg-indigo-500 rounded-t-md transition-all"
                          style={{ height: `${Math.max(12, d.pct)}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-slate-500 truncate max-w-full">
                        {d.month === "Undated" ? "Undated" : d.month.slice(5)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {insights.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
                No insights yet. Click <strong>Analyze My Year</strong> to synthesize your records.
              </div>
            ) : (
              (["pattern", "turning_point", "blind_spot"] as InsightCategory[]).map((cat) => (
                <section key={cat} className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-800">
                    {CATEGORY_META[cat].label}
                  </h3>
                  <div className="grid md:grid-cols-2 gap-4">
                    {groupedInsights[cat].map((ins) => (
                      <div
                        key={ins.id}
                        className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3 flex flex-col justify-between"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-semibold text-slate-900">{ins.title}</h4>
                            <span
                              className={`shrink-0 text-[10px] font-medium border px-2 py-0.5 rounded-full ${
                                CONFIDENCE_STYLE[ins.confidence] || CONFIDENCE_STYLE.Medium
                              }`}
                            >
                              {ins.confidence}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed">{ins.summary}</p>

                          {ins.revisionNote && (
                            <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-[11px] text-indigo-800">
                              {ins.revisionNote}
                            </div>
                          )}

                          <div className="space-y-1.5 pt-1">
                            {ins.evidence.map((ev, idx) => (
                              <div
                                key={idx}
                                className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600"
                              >
                                &ldquo;{ev.quote}&rdquo;{" "}
                                <span className="text-slate-400">
                                  — {ev.source} ({ev.date})
                                </span>
                              </div>
                            ))}
                          </div>

                          <p className="text-[11px] italic text-slate-500">
                            Honesty note: {ins.evidenceNote}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-slate-100">
                          {challengingId === ins.id ? (
                            <div className="space-y-2">
                              <textarea
                                rows={2}
                                value={challengeText}
                                onChange={(e) => setChallengeText(e.target.value)}
                                placeholder="Why do you disagree or what context is missing?"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                              />
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handleChallengeSubmit(ins.id)}
                                  disabled={challengeBusy || !challengeText.trim()}
                                  className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white disabled:opacity-50"
                                >
                                  {challengeBusy ? "Re-evaluating..." : "Submit Challenge"}
                                </button>
                                <button
                                  onClick={() => {
                                    setChallengingId(null);
                                    setChallengeText("");
                                  }}
                                  className="rounded-lg border border-slate-200 px-3 py-1 text-xs text-slate-600"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setChallengingId(ins.id);
                                setChallengeText("");
                              }}
                              className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                            >
                              Challenge / Refine
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        )}

        {/* TAB 3: ASK & CHALLENGE */}
        {tab === "chat" && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Ask &amp; Challenge</h2>
              <p className="text-xs text-slate-500">
                Answers are grounded strictly in your year&rsquo;s records and current insights.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {STARTER_CHIPS.map((chip) => (
                <button
                  key={chip}
                  onClick={() => handleSendChat(chip)}
                  disabled={chatBusy}
                  className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>

            <div className="border border-slate-200 rounded-xl p-4 min-h-[260px] max-h-[460px] overflow-y-auto space-y-4 bg-slate-50">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-12">
                  Click a starter prompt above or ask your own question below.
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3.5 text-xs space-y-2 ${
                      m.role === "user"
                        ? "bg-indigo-600 text-white ml-auto max-w-[80%]"
                        : "bg-white border border-slate-200 text-slate-800 max-w-[90%]"
                    }`}
                  >
                    <p className="leading-relaxed whitespace-pre-wrap">{m.content}</p>
                    {m.citations?.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {m.citations.map((c, idx) => (
                          <div key={idx} className="text-[11px] bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-600">
                            &ldquo;{c.quote}&rdquo; — {c.source} ({c.date})
                          </div>
                        ))}
                      </div>
                    )}
                    {m.evidenceNote && (
                      <p className="text-[11px] italic text-slate-500">
                        Note: {m.evidenceNote}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat(chatInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask a question about your year..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatBusy || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {chatBusy ? "Thinking..." : "Ask"}
              </button>
            </form>
          </div>
        )}

        {/* TAB 4: NEXT-YEAR PLAN */}
        {tab === "plan" && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Next-Year Plan</h2>
                <p className="text-xs text-slate-500">
                  Keep / Stop / Start themes and 3–5 concrete quarterly commitments linked to insights.
                </p>
              </div>
              <div className="flex gap-2">
                {plan && (
                  <button
                    onClick={() => handleSavePlan(plan.themes, plan.commitments)}
                    disabled={planSaving}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {planSaving ? "Saving..." : "Save Edits"}
                  </button>
                )}
                <button
                  onClick={handleGeneratePlan}
                  disabled={planBusy || insights.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${planBusy ? "animate-spin" : ""}`} />
                  {planBusy ? "Building..." : plan ? "Regenerate Plan" : "Generate Plan"}
                </button>
              </div>
            </div>

            {!plan ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
                No plan yet. Generate insights first, then click <strong>Generate Plan</strong>.
              </div>
            ) : (
              <>
                <div className="grid md:grid-cols-3 gap-4">
                  {(["keep", "stop", "start"] as const).map((kind) => (
                    <div key={kind} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {kind}
                      </h3>
                      {plan.themes
                        .filter((t) => t.kind === kind)
                        .map((theme) => (
                          <div key={theme.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                            <input
                              value={theme.title}
                              onChange={(e) =>
                                setPlan({
                                  ...plan,
                                  themes: plan.themes.map((t) =>
                                    t.id === theme.id ? { ...t, title: e.target.value } : t
                                  ),
                                })
                              }
                              className="w-full bg-transparent text-xs font-semibold text-slate-900 focus:outline-none"
                            />
                            <p className="text-[11px] text-slate-600">{theme.rationale}</p>
                            <div className="flex flex-wrap gap-1 pt-1">
                              {theme.linkedInsightIds.map((id) => (
                                <span
                                  key={id}
                                  className="text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded"
                                >
                                  ↳ {insightTitleById(id)}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                    </div>
                  ))}
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">Quarterly Commitments</h3>
                  <div className="space-y-3">
                    {plan.commitments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-slate-200 p-4 flex items-start justify-between gap-4"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold bg-slate-900 text-white px-2 py-0.5 rounded">
                              {c.quarter}
                            </span>
                            <input
                              value={c.title}
                              onChange={(e) =>
                                setPlan({
                                  ...plan,
                                  commitments: plan.commitments.map((item) =>
                                    item.id === c.id ? { ...item, title: e.target.value } : item
                                  ),
                                })
                              }
                              className="flex-1 text-xs font-semibold text-slate-900 bg-transparent focus:outline-none"
                            />
                          </div>
                          <input
                            value={c.actionStep}
                            onChange={(e) =>
                              setPlan({
                                ...plan,
                                commitments: plan.commitments.map((item) =>
                                  item.id === c.id
                                    ? { ...item, actionStep: e.target.value }
                                    : item
                                ),
                              })
                            }
                            className="w-full text-xs text-slate-600 bg-transparent focus:outline-none"
                          />
                          <div className="flex flex-wrap gap-1 pt-1">
                            {c.linkedInsightIds.map((id) => (
                              <span
                                key={id}
                                className="text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded"
                              >
                                ↳ {insightTitleById(id)}
                              </span>
                            ))}
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            setPlan({
                              ...plan,
                              commitments: plan.commitments.filter((item) => item.id !== c.id),
                            })
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 5: SHAREABLE STORY */}
        {tab === "story" && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 no-print">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Privacy-Safe Shareable Story
                  </h2>
                  <p className="text-xs text-slate-500">
                    Hard privacy guarantee: private records and any insight citing them are excluded before generation.
                  </p>
                </div>
                <div className="flex gap-2">
                  {story && (
                    <>
                      <button
                        onClick={copyStoryMarkdown}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {copiedMd ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedMd ? "Copied!" : "Copy Markdown"}
                      </button>
                      <button
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print / PDF
                      </button>
                    </>
                  )}
                  <button
                    onClick={handleGenerateStory}
                    disabled={storyBusy || records.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {storyBusy ? "Generating..." : story ? "Regenerate Story" : "Generate Story"}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  Privacy preview: <strong>{privateCount} private entries</strong> and{" "}
                  <strong>{previewExcludedInsights} private/mixed insights</strong> will be excluded from this story.
                </span>
              </div>
            </div>

            {!story ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500 no-print">
                Click <strong>Generate Story</strong> to create your shareable Year-in-Review narrative.
              </div>
            ) : (
              <article className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-6">
                <header className="space-y-2 border-b border-slate-200 pb-6">
                  <p className="text-[11px] font-medium uppercase tracking-widest text-indigo-600">
                    Year in Review
                  </p>
                  <h2 className="text-2xl font-bold text-slate-900">{story.headline}</h2>
                  <p className="text-sm text-slate-600">{story.subtitle}</p>
                  <p className="text-[11px] text-emerald-700 pt-1">
                    Excluded {story.excludedPrivateRecords} private entries and{" "}
                    {story.excludedPrivateInsights} private/mixed insights from this story.
                  </p>
                </header>

                <div className="space-y-5">
                  {story.chapters.map((ch, idx) => (
                    <section key={idx} className="space-y-2">
                      <h3 className="text-base font-semibold text-slate-900">{ch.title}</h3>
                      <p className="text-sm text-slate-700 leading-relaxed">{ch.body}</p>
                      {ch.highlight && (
                        <blockquote className="border-l-4 border-indigo-400 pl-4 italic text-sm text-slate-600">
                          {ch.highlight}
                        </blockquote>
                      )}
                    </section>
                  ))}
                </div>

                <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">Key Turning Points</h3>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                      {story.turningPoints.map((tp, idx) => (
                        <li key={idx}>{tp}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">Lessons Learned</h3>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                      {story.lessonsLearned.map((l, idx) => (
                        <li key={idx}>{l}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-1">
                    Outlook for Next Year
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{story.outlook}</p>
                </div>
              </article>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
