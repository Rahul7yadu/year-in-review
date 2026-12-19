import { describe, expect, it } from "vitest";
import { shareableScope } from "@/lib/evidence";
import { isPlanStale } from "@/lib/staleness";
import type { InsightItem, NextYearPlan } from "@/lib/types";

const insight = { id: "a", updatedAt: "2026-02-01T00:00:00.000Z" } as InsightItem;
const plan = (updatedAt: string, id = "a"): NextYearPlan => ({
  updatedAt,
  themes: [{ id: "t", kind: "keep", title: "t", rationale: "r", linkedInsightIds: [id] }],
  commitments: [],
});

describe("isPlanStale", () => {
  it("flags newer or missing insights only", () => {
    expect(isPlanStale(plan("2026-03-01T00:00:00.000Z"), [insight])).toBe(false);
    expect(isPlanStale(plan("2026-01-01T00:00:00.000Z"), [insight])).toBe(true);
    expect(isPlanStale(plan("2026-03-01T00:00:00.000Z", "gone"), [insight])).toBe(true);
  });
});

describe("shareableScope", () => {
  it("withholds a private insight, its records, and insights citing them", () => {
    const cite = (recordId: string) => [{ recordId, quote: "q", source: "s", date: "Undated" }];
    const { publicRecords, safeInsights } = shareableScope(
      [
        { id: "1", isPrivate: false },
        { id: "2", isPrivate: false },
      ],
      [
        { isPrivate: true, evidence: cite("1") },
        { isPrivate: false, evidence: cite("1") },
        { isPrivate: false, evidence: cite("2") },
      ]
    );
    expect(publicRecords.map((r) => r.id)).toEqual(["2"]);
    expect(safeInsights).toHaveLength(1);
  });
});
