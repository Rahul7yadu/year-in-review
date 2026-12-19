"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { AnimatePresence, motion } from "motion/react";
import { MessageSquareWarning, RefreshCw } from "lucide-react";
import {
  Button,
  Card,
  cn,
  ConfidenceMeter,
  EmptyState,
  PageHeader,
  SectionTitle,
  Skeleton,
  SkeletonText,
  StagedStatus,
  Textarea,
} from "@/components/ui";
import type { InsightCategory, InsightItem, YearRecord } from "@/lib/types";
import type { Notify } from "./shared";
import { Citation } from "./Citation";
import { computeCoverage, type MonthCoverage } from "@/lib/coverage";

const CATEGORY_META: Record<InsightCategory, { label: string; dot: string }> = {
  pattern: { label: "Patterns", dot: "bg-pattern" },
  turning_point: { label: "Turning points", dot: "bg-turning" },
  blind_spot: { label: "Blind spots", dot: "bg-blind" },
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface InsightsTabProps extends Notify {
  onStoryDiscarded: () => void;
  records: YearRecord[];
  insights: InsightItem[];
  setInsights: Dispatch<SetStateAction<InsightItem[]>>;
  analyzing: boolean;
  onAnalyze: () => void;
  onGoToSources: () => void;
  selectedModel: string;
}

function energyColor({ count, avgEnergy }: MonthCoverage) {
  if (count === 0) return "border border-dashed border-line-strong";
  if (avgEnergy === null || Math.abs(avgEnergy) < 0.5) return "bg-accent/60";
  if (avgEnergy < 0) return avgEnergy <= -1.5 ? "bg-danger" : "bg-danger/55";
  return avgEnergy >= 1.5 ? "bg-success" : "bg-success/55";
}

function energyLabel({ avgEnergy }: MonthCoverage) {
  return avgEnergy === null ? "energy not scored" : `average energy ${avgEnergy}`;
}

/** Step 2: monthly activity chart, insight cards, and the challenge form. */
export function InsightsTab({
  records,
  insights,
  setInsights,
  onStoryDiscarded,
  analyzing,
  onAnalyze,
  onGoToSources,
  selectedModel,
  showError,
  showInfo,
  clearBanner,
}: InsightsTabProps) {
  const [challengingId, setChallengingId] = useState<string | null>(null);
  const [challengeText, setChallengeText] = useState("");
  const [challengeBusy, setChallengeBusy] = useState(false);

  const coverage = useMemo(() => computeCoverage(records), [records]);
  const maxCount = Math.max(1, ...coverage.months.map((m) => m.count));
  const monthSummary = coverage.months
    .map((m) => `${m.month} ${m.count} entries, ${energyLabel(m)}`)
    .join("; ");

  async function handleTogglePrivate(id: string, isPrivate: boolean) {
    clearBanner();
    try {
      const res = await fetch(`/api/insights/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPrivate }),
      });
      if (!res.ok) return showError((await res.json()).error || "Failed to update insight.");
      setInsights((prev) => prev.map((i) => (i.id === id ? { ...i, isPrivate } : i)));
      if (isPrivate) onStoryDiscarded();
    } catch {
      showError("Network error while updating the insight.");
    }
  }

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

  const analyzeSteps = [
    `Reading ${records.length} entries`,
    "Finding patterns",
    "Locating turning points",
    "Checking for blind spots",
    "Citing evidence",
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Step 2"
        title="What the year says"
        description="Every insight carries a confidence level, exact citations, and an honesty note when the data is thin."
        actions={
          <Button variant="primary" onClick={onAnalyze} loading={analyzing} disabled={records.length === 0}>
            <RefreshCw />
            {analyzing ? "Analyzing" : insights.length ? "Re-analyze" : "Analyze my year"}
          </Button>
        }
      />

      {coverage.months.length > 0 && (
        <Card className="p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <SectionTitle>Month by month</SectionTitle>
            <span className="figure text-xs text-muted">
              {records.length} total{coverage.undated > 0 && ` · ${coverage.undated} undated`}
            </span>
          </div>
          <div role="img" aria-label={monthSummary} className="flex h-32 items-end gap-1.5">
            {coverage.months.map((d, i) => (
              <div
                key={d.month}
                title={`${d.month}: ${d.count} entries, ${energyLabel(d)}`}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              >
                <span className="figure text-xs text-muted">{d.count}</span>
                <motion.div
                  className={cn("w-full max-w-7 origin-bottom rounded-t-sm", energyColor(d))}
                  style={{ height: d.count ? `${Math.max(8, (d.count / maxCount) * 100) * 0.7}%` : "8%" }}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.5, delay: i * 0.03, ease: [0.2, 0.8, 0.2, 1] }}
                />
                <span className="figure max-w-full truncate text-xs text-muted">
                  {MONTHS[Number(d.month.slice(5)) - 1]}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">
            Red months drained you, green months energized you, blue is neutral or not yet analyzed. Dashed means no
            entries.
          </p>
        </Card>
      )}

      {analyzing ? (
        <div className="space-y-5">
          <StagedStatus steps={analyzeSteps} />
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Card key={i} className="space-y-4 p-5">
                <div className="flex justify-between">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-4 w-14" />
                </div>
                <SkeletonText lines={3} />
                <Skeleton className="h-10 w-full" />
              </Card>
            ))}
          </div>
        </div>
      ) : insights.length === 0 ? (
        <EmptyState
          title="No insights yet"
          body={
            records.length === 0
              ? "Add some entries first. The analysis needs something to read."
              : `${records.length} entries are ready. Run the analysis to find patterns, turning points, and blind spots.`
          }
          action={
            records.length === 0 ? (
              <Button variant="secondary" size="sm" onClick={onGoToSources}>
                Go to sources
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={onAnalyze}>
                Analyze my year
              </Button>
            )
          }
        />
      ) : (
        (["pattern", "turning_point", "blind_spot"] as InsightCategory[]).map((cat) =>
          groupedInsights[cat].length === 0 ? null : (
            <section key={cat} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className={cn("h-2 w-2 rounded-full", CATEGORY_META[cat].dot)} aria-hidden="true" />
                <SectionTitle count={groupedInsights[cat].length}>{CATEGORY_META[cat].label}</SectionTitle>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {groupedInsights[cat].map((ins, i) => (
                  <motion.article
                    key={ins.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: i * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
                    className="flex flex-col rounded-lg border border-line bg-surface"
                  >
                    <div className="flex-1 space-y-3 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="font-display text-lg leading-snug text-ink">{ins.title}</h4>
                        <span className="pt-1">
                          <ConfidenceMeter level={ins.confidence} />
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-ink-2">{ins.summary}</p>
                      <label className="flex items-center gap-2 text-xs text-muted">
                        <input
                          type="checkbox"
                          checked={Boolean(ins.isPrivate)}
                          onChange={(e) => handleTogglePrivate(ins.id, e.target.checked)}
                          className="accent-private"
                        />
                        Private: keep out of the story
                      </label>

                      {ins.revisionNote && (
                        <p className="rounded border-l-2 border-accent bg-accent-soft/60 px-3 py-2 text-xs text-ink-2">
                          <span className="font-medium text-accent">Revised · </span>
                          {ins.revisionNote}
                        </p>
                      )}

                      <ul className="space-y-2 pt-1">
                        {ins.evidence.map((ev, idx) => (
                          <li key={idx}>
                            <Citation citation={ev} records={records} />
                          </li>
                        ))}
                      </ul>

                      <p className="text-xs text-muted">
                        <span className="font-medium text-ink-2">Honesty note: </span>
                        {ins.evidenceNote}
                      </p>
                    </div>

                    <div className="border-t border-line px-5 py-3">
                      <AnimatePresence mode="wait" initial={false}>
                        {challengingId === ins.id ? (
                          <motion.div
                            key="form"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                            className="space-y-2 overflow-hidden"
                          >
                            <Textarea
                              rows={2}
                              autoFocus
                              aria-label={`Challenge insight: ${ins.title}`}
                              value={challengeText}
                              onChange={(e) => setChallengeText(e.target.value)}
                              placeholder="What's wrong, or what context is missing?"
                            />
                            <div className="flex gap-2">
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => handleChallengeSubmit(ins.id)}
                                loading={challengeBusy}
                                disabled={!challengeText.trim()}
                              >
                                {challengeBusy ? "Re-evaluating" : "Submit challenge"}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setChallengingId(null);
                                  setChallengeText("");
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </motion.div>
                        ) : (
                          <motion.div key="cta" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                            <button
                              onClick={() => {
                                setChallengingId(ins.id);
                                setChallengeText("");
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent transition-colors hover:text-accent-hover"
                            >
                              <MessageSquareWarning className="h-3.5 w-3.5" />
                              Challenge this
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.article>
                ))}
              </div>
            </section>
          )
        )
      )}
    </div>
  );
}
