"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import type { InsightItem, NextYearPlan, PlanTheme, QuarterlyCommitment } from "@/lib/types";
import type { Notify } from "./shared";

interface PlanTabProps extends Notify {
  plan: NextYearPlan | null;
  setPlan: Dispatch<SetStateAction<NextYearPlan | null>>;
  insights: InsightItem[];
  selectedModel: string;
}

/** Step 4: generate, edit, and save the next-year plan. */
export function PlanTab({ plan, setPlan, insights, selectedModel, showError, showInfo, clearBanner }: PlanTabProps) {
  const [planBusy, setPlanBusy] = useState(false);
  const [planSaving, setPlanSaving] = useState(false);

  async function handleGeneratePlan() {
    setPlanBusy(true);
    clearBanner();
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

  function insightTitleById(id: string): string {
    return insights.find((i) => i.id === id)?.title || "Insight";
  }

  return (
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
                        aria-label="Theme title"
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
                        aria-label={`${c.quarter} commitment title`}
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
                      aria-label={`${c.quarter} action step`}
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
                    aria-label={`Remove commitment: ${c.title}`}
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
  );
}
