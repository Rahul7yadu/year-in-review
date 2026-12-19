"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowUp, CornerDownRight, RefreshCw, Save, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  cn,
  EmptyState,
  Field,
  Input,
  PageHeader,
  SectionTitle,
  Skeleton,
  SkeletonText,
  StagedStatus,
  StaleBanner,
} from "@/components/ui";
import { isPlanStale } from "@/lib/staleness";
import type { InsightItem, NextYearPlan, PlanTheme, QuarterlyCommitment } from "@/lib/types";
import type { Notify } from "./shared";

interface PlanTabProps extends Notify {
  plan: NextYearPlan | null;
  setPlan: Dispatch<SetStateAction<NextYearPlan | null>>;
  insights: InsightItem[];
  selectedModel: string;
  onGoToInsights: () => void;
  onStoryDiscarded: () => void;
}

/** Step 4: generate, edit, and save the next-year plan. */
export function PlanTab({ plan, setPlan, insights, selectedModel, onGoToInsights, onStoryDiscarded, showError, showInfo, clearBanner }: PlanTabProps) {
  const [planBusy, setPlanBusy] = useState(false);
  const [planSaving, setPlanSaving] = useState(false);
  const [hours, setHours] = useState("");
  const [fixed, setFixed] = useState("");

  function moveCommitment(index: number, step: -1 | 1) {
    if (!plan) return;
    const commitments = [...plan.commitments];
    const [item] = commitments.splice(index, 1);
    commitments.splice(index + step, 0, item);
    handleSavePlan(plan.themes, commitments);
  }

  async function handleGeneratePlan() {
    setPlanBusy(true);
    clearBanner();
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: selectedModel,
          constraints: { hoursPerWeek: hours ? Number(hours) : undefined, fixed: fixed || undefined },
        }),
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
      if (data.storyDiscarded) onStoryDiscarded();
      showInfo("Plan changes saved.");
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
    <div className="space-y-8">
      <PageHeader
        eyebrow="Step 4"
        title="Next year, concretely"
        description="Keep, stop, and start themes, plus 3–5 quarterly commitments. Each one links back to the insight behind it. Click any text to edit."
        actions={
          <>
            {plan && (
              <Button variant="secondary" onClick={() => handleSavePlan(plan.themes, plan.commitments)} loading={planSaving}>
                <Save />
                {planSaving ? "Saving" : "Save edits"}
              </Button>
            )}
            <Button variant="primary" onClick={handleGeneratePlan} loading={planBusy} disabled={insights.length === 0}>
              <RefreshCw />
              {planBusy ? "Building" : plan ? "Regenerate" : "Generate plan"}
            </Button>
          </>
        }
      />

      {insights.length > 0 && (
        <Card className="grid gap-4 p-5 sm:grid-cols-[10rem_1fr]">
          <Field id="plan-hours" label="Free hours a week">
            <Input id="plan-hours" type="number" min={0} max={168} value={hours} onChange={(e) => setHours(e.target.value)} />
          </Field>
          <Field id="plan-fixed" label="Fixed commitments" hint="Used the next time you generate or regenerate.">
            <Input id="plan-fixed" value={fixed} onChange={(e) => setFixed(e.target.value)} placeholder="New job in March, evening classes" />
          </Field>
        </Card>
      )}

      {planBusy ? (
        <div className="space-y-5">
          <StagedStatus steps={["Reviewing insights", "Choosing what to keep and stop", "Drafting commitments", "Linking evidence"]} />
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Card key={i} className="space-y-4 p-5">
                <Skeleton className="h-3 w-12" />
                <SkeletonText lines={3} />
              </Card>
            ))}
          </div>
        </div>
      ) : !plan ? (
        <EmptyState
          title="No plan yet"
          body={
            insights.length === 0
              ? "The plan is built from your insights. Generate those first."
              : "Turn your insights into keep, stop, and start themes and quarterly commitments."
          }
          action={
            insights.length === 0 ? (
              <Button variant="secondary" size="sm" onClick={onGoToInsights}>
                Go to insights
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={handleGeneratePlan}>
                Generate plan
              </Button>
            )
          }
        />
      ) : (
        <>
          {isPlanStale(plan, insights) && (
            <StaleBanner text="Out of date: your insights changed after this plan was saved. Regenerate it." />
          )}
          <div className="grid gap-4 md:grid-cols-3">
            {(["keep", "stop", "start"] as const).map((kind, col) => (
              <motion.section
                key={kind}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: col * 0.06, ease: [0.2, 0.8, 0.2, 1] }}
                className="space-y-3"
              >
                <h3 className={cn("eyebrow flex items-center gap-2", KIND_COLOR[kind])}>
                  <span className="h-px w-4 bg-current" aria-hidden="true" />
                  {kind}
                </h3>
                {plan.themes
                  .filter((t) => t.kind === kind)
                  .map((theme) => (
                    <Card key={theme.id} className="space-y-2 p-4">
                      <input
                        aria-label="Theme title"
                        value={theme.title}
                        onChange={(e) =>
                          setPlan({
                            ...plan,
                            themes: plan.themes.map((t) => (t.id === theme.id ? { ...t, title: e.target.value } : t)),
                          })
                        }
                        className={INLINE_EDIT + " font-display text-base font-medium"}
                      />
                      <p className="text-sm leading-relaxed text-ink-2">{theme.rationale}</p>
                      <LinkedInsights ids={theme.linkedInsightIds} titleOf={insightTitleById} />
                    </Card>
                  ))}
              </motion.section>
            ))}
          </div>

          <section className="space-y-3">
            <SectionTitle count={plan.commitments.length}>Quarterly commitments</SectionTitle>
            <Card className="divide-y divide-line overflow-hidden">
              <AnimatePresence initial={false}>
                {plan.commitments.map((c, index) => (
                  <motion.div
                    key={c.id}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                  >
                    <div className="group flex items-start gap-4 px-5 py-4">
                      <input
                        type="checkbox"
                        aria-label={`Done: ${c.title}`}
                        checked={Boolean(c.done)}
                        onChange={(e) =>
                          handleSavePlan(
                            plan.themes,
                            plan.commitments.map((item) => (item.id === c.id ? { ...item, done: e.target.checked } : item))
                          )
                        }
                        className="mt-2 accent-success"
                      />
                      <span className="figure w-8 shrink-0 pt-1 text-sm font-medium text-accent">{c.quarter}</span>
                      <div className="min-w-0 flex-1 space-y-1">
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
                          className={INLINE_EDIT + " text-sm font-medium"}
                        />
                        <input
                          aria-label={`${c.quarter} action step`}
                          value={c.actionStep}
                          onChange={(e) =>
                            setPlan({
                              ...plan,
                              commitments: plan.commitments.map((item) =>
                                item.id === c.id ? { ...item, actionStep: e.target.value } : item
                              ),
                            })
                          }
                          className={INLINE_EDIT + " text-sm text-ink-2"}
                        />
                        <LinkedInsights ids={c.linkedInsightIds} titleOf={insightTitleById} />
                        <label className="flex items-center gap-2 pt-1 text-xs text-muted">
                          <input
                            type="checkbox"
                            checked={Boolean(c.isPrivate)}
                            onChange={(e) => {
                              const commitments = plan.commitments.map((item) =>
                                item.id === c.id ? { ...item, isPrivate: e.target.checked } : item
                              );
                              // Saved at once so a privacy choice is never left pending.
                              handleSavePlan(plan.themes, commitments);
                            }}
                            className="accent-private"
                          />
                          Private: keep out of the story
                        </label>
                      </div>
                      <Button size="icon" variant="ghost" aria-label={`Move up: ${c.title}`} disabled={index === 0} onClick={() => moveCommitment(index, -1)}>
                        <ArrowUp />
                      </Button>
                      <Button size="icon" variant="ghost" aria-label={`Move down: ${c.title}`} disabled={index === plan.commitments.length - 1} onClick={() => moveCommitment(index, 1)}>
                        <ArrowDown />
                      </Button>
                      <Button
                        size="icon"
                        variant="danger"
                        onClick={() =>
                          setPlan({
                            ...plan,
                            commitments: plan.commitments.filter((item) => item.id !== c.id),
                          })
                        }
                        aria-label={`Remove commitment: ${c.title}`}
                        className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}

/** Inputs that read as text until hovered or focused. */
const INLINE_EDIT =
  "-mx-1.5 w-[calc(100%+0.75rem)] rounded-sm bg-transparent px-1.5 py-0.5 text-ink transition-colors duration-fast " +
  "hover:bg-sunken focus:bg-sunken focus:outline-none focus:ring-2 focus:ring-accent/30";

const KIND_COLOR = { keep: "text-success", stop: "text-blind", start: "text-accent" } as const;

function LinkedInsights({ ids, titleOf }: { ids: string[]; titleOf: (id: string) => string }) {
  if (ids.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 pt-1">
      {ids.map((id) => (
        <Badge key={id} tone="accent">
          <CornerDownRight />
          {titleOf(id)}
        </Badge>
      ))}
    </div>
  );
}
