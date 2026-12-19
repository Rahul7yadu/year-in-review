"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import { AlertTriangle, LogOut, Monitor, Moon, Settings2, Sun } from "lucide-react";
import type { WorkspaceState } from "@/lib/types";
import { DEFAULT_GEMINI_MODEL, SUPPORTED_MODELS } from "@/lib/models";
import { cn, Label, Popover, Select, Toast, type ToastMessage } from "./ui";
import { useTheme, type ThemePref } from "./ui/theme";
import { ChatTab as ChatTabView } from "./analyst/ChatTab";
import { InsightsTab as InsightsTabView } from "./analyst/InsightsTab";
import { NextStep } from "./analyst/NextStep";
import { PlanTab as PlanTabView } from "./analyst/PlanTab";
import { SourcesTab as SourcesTabView } from "./analyst/SourcesTab";
import { StoryTab as StoryTabView } from "./analyst/StoryTab";
import { TabBar, type TabId } from "./analyst/TabBar";
import type { Notify } from "./analyst/shared";

// All five panels stay mounted while hidden. With stable props from the parent, memo stops the
// four hidden ones re-rendering on every tab switch, toast, or unrelated state change.
const SourcesTab = memo(SourcesTabView);
const InsightsTab = memo(InsightsTabView);
const ChatTab = memo(ChatTabView);
const PlanTab = memo(PlanTabView);
const StoryTab = memo(StoryTabView);

const MODEL_STORAGE_KEY = "yir_selected_model";

const THEME_OPTIONS: { id: ThemePref; label: string; icon: typeof Sun }[] = [
  { id: "system", label: "System", icon: Monitor },
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
];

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
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastId = useRef(0);
  const [theme, setTheme] = useTheme();

  // Shared by the Sources and Insights tabs.
  const [analyzing, setAnalyzing] = useState(false);

  // Model selector state (persisted in localStorage)
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_GEMINI_MODEL);

  // A cookie so every AI route sees the lens without each request passing it.
  const [lens, setLens] = useState<"personal" | "team">("personal");

  useEffect(() => {
    if (document.cookie.includes("yir_lens=team")) setLens("team");
  }, []);

  function handleLensChange(next: "personal" | "team") {
    setLens(next);
    document.cookie = `yir_lens=${next}; path=/; max-age=31536000; samesite=lax`;
  }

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

  const showError = useCallback((text: string) => {
    setToast({ id: ++toastId.current, type: "error", text });
  }, []);
  const showInfo = useCallback((text: string) => {
    setToast({ id: ++toastId.current, type: "info", text });
  }, []);
  const clearBanner = useCallback(() => setToast(null), []);

  const notify = useMemo<Notify>(() => ({ showError, showInfo, clearBanner }), [showError, showInfo, clearBanner]);
  const discardStory = useCallback(() => setStory(null), []);
  const goToSources = useCallback(() => setTab("sources"), []);
  const goToInsights = useCallback(() => setTab("insights"), []);

  const handleAnalyze = useCallback(async () => {
    setAnalyzing(true);
    setToast(null);
    setTab("insights");
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Analysis failed.");
      setInsights(data.insights);
      setRecords((prev) => prev.map((r) => (r.id in data.energy ? { ...r, energy: data.energy[r.id] } : r)));
      showInfo(`Generated ${data.insights.length} evidence-backed insights.`);
    } catch {
      showError("Network error during analysis.");
    } finally {
      setAnalyzing(false);
    }
  }, [selectedModel, showError, showInfo]);

  async function handleLogoutClick() {
    await fetch("/api/auth/logout", { method: "POST" });
    onLogout();
  }

  const completed = useMemo<Record<TabId, boolean>>(
    () => ({
      sources: records.length > 0,
      insights: insights.length > 0,
      chat: messages.length > 0,
      plan: plan !== null,
      story: story !== null,
    }),
    [records.length, insights.length, messages.length, plan, story]
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-bg">
        <header className="no-print sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-md backdrop-saturate-150">
          <div className="mx-auto flex max-w-content items-center justify-between gap-4 px-4 pt-3 sm:px-6">
            <div className="flex items-baseline gap-3">
              <h1 className="font-display text-lg font-medium tracking-tight text-ink">
                Year in Review
              </h1>
              <span className="hidden text-xs text-muted sm:inline">an evidence-first retrospective</span>
            </div>

            <div className="flex items-center gap-1">
              <dl className="figure mr-2 hidden items-center gap-4 text-xs text-muted md:flex">
                <Stat label="entries" value={records.length} />
                <Stat label="private" value={privateCount} className={privateCount ? "text-private" : undefined} />
                <Stat label="insights" value={insights.length} />
              </dl>

              <Popover
                label="Settings"
                trigger={
                  <>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sunken text-xs font-medium text-ink-2">
                      {initialState.user.name.slice(0, 1).toUpperCase()}
                    </span>
                    <Settings2 className="h-4 w-4" />
                  </>
                }
              >
                <div className="border-b border-line px-2.5 pb-2.5 pt-1.5">
                  <p className="truncate text-sm font-medium text-ink">{initialState.user.name}</p>
                  <p className="truncate text-xs text-muted">{initialState.user.email}</p>
                </div>

                <div className="space-y-3 px-2.5 py-3">
                  <div>
                    <Label htmlFor="model-select">Model</Label>
                    <Select
                      id="model-select"
                      value={selectedModel}
                      onChange={(e) => handleModelChange(e.target.value)}
                    >
                      {SUPPORTED_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="lens-select">Reflecting on</Label>
                    <Select id="lens-select" value={lens} onChange={(e) => handleLensChange(e.target.value as "personal" | "team")}>
                      <option value="personal">My year</option>
                      <option value="team">A team&apos;s year</option>
                    </Select>
                  </div>

                  <fieldset>
                    <legend className="mb-1.5 text-xs font-medium text-ink-2">Theme</legend>
                    <div className="grid grid-cols-3 gap-1 rounded bg-sunken p-0.5">
                      {THEME_OPTIONS.map(({ id, label, icon: Icon }) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={theme === id}
                          onClick={() => setTheme(id)}
                          className={cn(
                            "flex h-7 items-center justify-center gap-1.5 rounded-sm text-xs transition-colors duration-fast",
                            theme === id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </div>

                <div className="border-t border-line pt-1.5">
                  <button
                    onClick={handleLogoutClick}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-sm text-ink-2 transition-colors hover:bg-sunken hover:text-ink"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              </Popover>
            </div>
          </div>

          <TabBar tab={tab} onSelect={setTab} completed={completed} />
        </header>

        <Toast toast={toast} onDismiss={clearBanner} />

        <main className="mx-auto max-w-content space-y-6 px-4 py-8 sm:px-6">
          {!initialState.envStatus.hasGeminiKey && (
            <div className="no-print flex items-start gap-3 rounded-lg border border-warn/30 bg-warn/5 px-4 py-3 text-sm text-ink-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              <p>
                <span className="font-medium text-ink">GEMINI_API_KEY is missing.</span> Add it to{" "}
                <code>.env.local</code> and restart the server to enable analysis, chat, revisions, planning, and
                story generation.
              </p>
            </div>
          )}

          {/* All panels stay mounted so drafts and busy flags survive tab switches. */}
          <div role="tabpanel" id="panel-sources" aria-labelledby="tab-sources" hidden={tab !== "sources"}>
            <SourcesTab records={records} setRecords={setRecords} analyzing={analyzing} onAnalyze={handleAnalyze} hasStory={story !== null} onStoryDiscarded={discardStory} {...notify} />
          </div>

          <div role="tabpanel" id="panel-insights" aria-labelledby="tab-insights" hidden={tab !== "insights"}>
            <InsightsTab onStoryDiscarded={discardStory} records={records} insights={insights} setInsights={setInsights} analyzing={analyzing} onAnalyze={handleAnalyze} onGoToSources={goToSources} selectedModel={selectedModel} {...notify} />
          </div>

          <div role="tabpanel" id="panel-chat" aria-labelledby="tab-chat" hidden={tab !== "chat"}>
            <ChatTab records={records} messages={messages} setMessages={setMessages} selectedModel={selectedModel} insights={insights} setInsights={setInsights} {...notify} />
          </div>

          <div role="tabpanel" id="panel-plan" aria-labelledby="tab-plan" hidden={tab !== "plan"}>
            <PlanTab onStoryDiscarded={discardStory} plan={plan} setPlan={setPlan} insights={insights} selectedModel={selectedModel} onGoToInsights={goToInsights} {...notify} />
          </div>

          <div role="tabpanel" id="panel-story" aria-labelledby="tab-story" hidden={tab !== "story"}>
            <StoryTab plan={plan} story={story} setStory={setStory} records={records} insights={insights} selectedModel={selectedModel} {...notify} />
          </div>
          <NextStep tab={tab} has={{ records: records.length > 0, insights: insights.length > 0 }} onSelect={setTab} />
        </main>
      </div>
    </MotionConfig>
  );
}

function Stat({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className={cn("flex items-baseline gap-1", className)}>
      <dd className="text-ink">{value}</dd>
      <dt>{label}</dt>
    </div>
  );
}
