import type { chatMessages, insights, plans, records, stories } from "@/db/schema";
import type {
  ChatMessageItem,
  InsightItem,
  NextYearPlan,
  ShareableStory,
  YearRecord,
} from "./types";

/**
 * Row → API shape. Every route returns these, so the client sees one shape per entity
 * and `userId` never leaves the server.
 */
export function toRecord(r: typeof records.$inferSelect): YearRecord {
  return {
    id: r.id,
    date: r.date,
    source: r.source,
    text: r.text,
    tags: r.tags,
    isPrivate: r.isPrivate,
    energy: r.energy,
    createdAt: r.createdAt.toISOString(),
  };
}

export function toInsight(i: typeof insights.$inferSelect): InsightItem {
  return {
    id: i.id,
    category: i.category,
    title: i.title,
    summary: i.summary,
    confidence: i.confidence,
    evidence: i.evidence,
    evidenceNote: i.evidenceNote,
    revisionNote: i.revisionNote,
    isPrivate: i.isPrivate,
    updatedAt: i.updatedAt.toISOString(),
  };
}

export function toMessage(m: typeof chatMessages.$inferSelect): ChatMessageItem {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    citations: m.citations,
    evidenceNote: m.evidenceNote,
    createdAt: m.createdAt.toISOString(),
  };
}

export function toPlan(p: typeof plans.$inferSelect): NextYearPlan {
  return { themes: p.themes, commitments: p.commitments, updatedAt: p.updatedAt.toISOString() };
}

export function toStory(s: typeof stories.$inferSelect): ShareableStory {
  return {
    headline: s.headline,
    subtitle: s.subtitle,
    chapters: s.chapters,
    turningPoints: s.turningPoints,
    lessonsLearned: s.lessonsLearned,
    outlook: s.outlook,
    shareToken: s.shareToken,
    excludedPrivateRecords: s.excludedPrivateRecords,
    excludedPrivateInsights: s.excludedPrivateInsights,
    updatedAt: s.updatedAt.toISOString(),
  };
}
