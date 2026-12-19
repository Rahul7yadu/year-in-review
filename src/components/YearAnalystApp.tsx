"use client";

import { useState, useMemo, useEffect } from "react";
import { Sparkles, LogOut, AlertCircle, Database } from "lucide-react";
import type { WorkspaceState } from "@/lib/types";
import { DEFAULT_GEMINI_MODEL, SUPPORTED_MODELS } from "@/lib/models";
import { ChatTab } from "./analyst/ChatTab";
import { InsightsTab } from "./analyst/InsightsTab";
import { PlanTab } from "./analyst/PlanTab";
import { SourcesTab } from "./analyst/SourcesTab";
import { StoryTab } from "./analyst/StoryTab";
import { TabBar, type TabId } from "./analyst/TabBar";
import type { Notify } from "./analyst/shared";

const MODEL_STORAGE_KEY = "yir_selected_model";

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

  // Shared by the Sources and Insights tabs.
  const [analyzing, setAnalyzing] = useState(false);

  // Model selector state (persisted in localStorage)
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_GEMINI_MODEL);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MODEL_STORAGE_KEY);
      if (saved && SUPPORTED_MODELS.some((m) => m.id === saved)) {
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

  function showError(text: string) {
    setBanner({ type: "error", text });
  }
  function showInfo(text: string) {
    setBanner({ type: "info", text });
  }

  const notify: Notify = { showError, showInfo, clearBanner: () => setBanner(null) };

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

  async function handleLogoutClick() {
    await fetch("/api/auth/logout", { method: "POST" });
    onLogout();
  }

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
              {SUPPORTED_MODELS.map((m) => (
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

        <TabBar tab={tab} onSelect={setTab} />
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

        <div aria-live="polite">
        {banner && (
          <div
            role={banner.type === "error" ? "alert" : undefined}
            className={`flex items-start justify-between gap-2 rounded-xl border px-4 py-3 text-xs no-print ${
              banner.type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <span>{banner.text}</span>
            <button aria-label="Dismiss message" onClick={() => setBanner(null)} className="font-semibold opacity-70 hover:opacity-100">
              ×
            </button>
          </div>
        )}
        </div>

        {/* All panels stay mounted so drafts and busy flags survive tab switches. */}
        <div role="tabpanel" id="panel-sources" aria-labelledby="tab-sources" hidden={tab !== "sources"}>
          <SourcesTab records={records} setRecords={setRecords} analyzing={analyzing} onAnalyze={handleAnalyze} hasStory={story !== null} onStoryDiscarded={() => setStory(null)} {...notify} />
        </div>

        <div role="tabpanel" id="panel-insights" aria-labelledby="tab-insights" hidden={tab !== "insights"}>
          <InsightsTab records={records} insights={insights} setInsights={setInsights} analyzing={analyzing} onAnalyze={handleAnalyze} selectedModel={selectedModel} {...notify} />
        </div>

        <div role="tabpanel" id="panel-chat" aria-labelledby="tab-chat" hidden={tab !== "chat"}>
          <ChatTab messages={messages} setMessages={setMessages} selectedModel={selectedModel} {...notify} />
        </div>

        <div role="tabpanel" id="panel-plan" aria-labelledby="tab-plan" hidden={tab !== "plan"}>
          <PlanTab plan={plan} setPlan={setPlan} insights={insights} selectedModel={selectedModel} {...notify} />
        </div>

        <div role="tabpanel" id="panel-story" aria-labelledby="tab-story" hidden={tab !== "story"}>
          <StoryTab story={story} setStory={setStory} records={records} insights={insights} selectedModel={selectedModel} {...notify} />
        </div>
      </main>
    </div>
  );
}
