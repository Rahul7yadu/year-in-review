import type { InsightItem, NextYearPlan, ShareableStory, YearRecord } from "./types";

const newer = (a: string | undefined, b: string) => Boolean(a && a > b);

/** True when an insight changed or disappeared after the plan was saved. */
export function isPlanStale(plan: NextYearPlan | null, insights: InsightItem[]): boolean {
  if (!plan?.updatedAt) return false;
  const since = plan.updatedAt;
  const ids = new Set(insights.map((i) => i.id));
  return (
    insights.some((i) => newer(i.updatedAt, since)) ||
    [...plan.themes, ...plan.commitments].some((item) => item.linkedInsightIds.some((id) => !ids.has(id)))
  );
}

/** True when records, insights, or the plan changed after the story was written. */
export function isStoryStale(
  story: ShareableStory | null,
  records: YearRecord[],
  insights: InsightItem[],
  plan: NextYearPlan | null
): boolean {
  if (!story?.updatedAt) return false;
  const since = story.updatedAt;
  return (
    records.some((r) => newer(r.createdAt, since)) ||
    insights.some((i) => newer(i.updatedAt, since)) ||
    newer(plan?.updatedAt, since)
  );
}
