"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { RefreshCw } from "lucide-react";
import type { InsightCategory, InsightItem, YearRecord } from "@/lib/types";
import type { Notify } from "./shared";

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

interface InsightsTabProps extends Notify {
  records: YearRecord[];
  insights: InsightItem[];
  setInsights: Dispatch<SetStateAction<InsightItem[]>>;
  analyzing: boolean;
  onAnalyze: () => void;
  selectedModel: string;
}

/** Step 2: monthly activity chart, insight cards, and the challenge form. */
export function InsightsTab({
  records,
  insights,
  setInsights,
  analyzing,
  onAnalyze,
  selectedModel,
  showError,
  showInfo,
  clearBanner,
}: InsightsTabProps) {
  const [challengingId, setChallengingId] = useState<string | null>(null);
  const [challengeText, setChallengeText] = useState("");
  const [challengeBusy, setChallengeBusy] = useState(false);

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

  async function handleChallengeSubmit(id: string) {
    if (!challengeText.trim()) return;
    setChallengeBusy(true);
    clearBanner();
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

  const groupedInsights: Record<InsightCategory, InsightItem[]> = {
    pattern: insights.filter((i) => i.category === "pattern"),
    turning_point: insights.filter((i) => i.category === "turning_point"),
    blind_spot: insights.filter((i) => i.category === "blind_spot"),
  };

  return (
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
          onClick={onAnalyze}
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
          <div
          role="img"
          aria-label={`Entries per month: ${monthlyData.map((d) => `${d.month} ${d.count}`).join(", ")}`}
          className="flex items-end gap-2 h-28"
        >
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
                          aria-label={`Challenge insight: ${ins.title}`}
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
  );
}
