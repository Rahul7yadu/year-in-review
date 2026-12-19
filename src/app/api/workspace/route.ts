import { NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { records, insights, chatMessages, plans, stories } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/gemini";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured in .env.local." },
      { status: 503 }
    );
  }

  try {
    const db = getDb();
    const [userRecords, userInsights, userMessages, userPlans, userStories] =
      await Promise.all([
        db
          .select()
          .from(records)
          .where(eq(records.userId, user.id))
          .orderBy(desc(records.date), desc(records.createdAt)),
        db
          .select()
          .from(insights)
          .where(eq(insights.userId, user.id))
          .orderBy(asc(insights.createdAt)),
        db
          .select()
          .from(chatMessages)
          .where(eq(chatMessages.userId, user.id))
          .orderBy(asc(chatMessages.createdAt)),
        db.select().from(plans).where(eq(plans.userId, user.id)),
        db.select().from(stories).where(eq(stories.userId, user.id)),
      ]);

    const planRow = userPlans[0] ?? null;
    const storyRow = userStories[0] ?? null;

    return NextResponse.json({
      user,
      records: userRecords.map((r) => ({
        id: r.id,
        date: r.date,
        source: r.source,
        text: r.text,
        tags: r.tags,
        isPrivate: r.isPrivate,
        energy: r.energy,
        createdAt: r.createdAt.toISOString(),
      })),
      insights: userInsights.map((i) => ({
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
      })),
      messages: userMessages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        citations: m.citations,
        evidenceNote: m.evidenceNote,
        createdAt: m.createdAt.toISOString(),
      })),
      plan: planRow
        ? {
            themes: planRow.themes,
            commitments: planRow.commitments,
            updatedAt: planRow.updatedAt.toISOString(),
          }
        : null,
      story: storyRow
        ? {
            headline: storyRow.headline,
            subtitle: storyRow.subtitle,
            chapters: storyRow.chapters,
            turningPoints: storyRow.turningPoints,
            lessonsLearned: storyRow.lessonsLearned,
            outlook: storyRow.outlook,
            shareToken: storyRow.shareToken,
            excludedPrivateRecords: storyRow.excludedPrivateRecords,
            excludedPrivateInsights: storyRow.excludedPrivateInsights,
            updatedAt: storyRow.updatedAt.toISOString(),
          }
        : null,
      envStatus: {
        hasGeminiKey: isGeminiConfigured(),
        hasDatabase: isDatabaseConfigured(),
      },
    });
  } catch (err) {
    console.error("Workspace GET error:", err);
    return NextResponse.json({ error: "Failed to load workspace." }, { status: 500 });
  }
}
