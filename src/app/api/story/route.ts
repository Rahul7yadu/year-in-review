import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { insights, plans, records, stories } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { lensNote } from "@/lib/prompt";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { StoryChapter } from "@/lib/types";
import { shareableScope } from "@/lib/evidence";

interface StoryPayload {
  headline: string;
  subtitle: string;
  chapters: StoryChapter[];
  turningPoints: string[];
  lessonsLearned: string[];
  outlook: string;
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured in .env.local." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const requestedModel = typeof body?.model === "string" ? body.model : undefined;
    const db = getDb();
    const [allRecords, allInsights, userPlans] = await Promise.all([
      db.select().from(records).where(eq(records.userId, user.id)),
      db.select().from(insights).where(eq(insights.userId, user.id)),
      db.select().from(plans).where(eq(plans.userId, user.id)),
    ]);

    // HARD PRIVACY FILTER: applied before anything is sent to Gemini.
    const { publicRecords, safeInsights } = shareableScope(allRecords, allInsights);
    const excludedPrivateRecords = allRecords.length - publicRecords.length;
    const excludedPrivateInsights = allInsights.length - safeInsights.length;

    if (publicRecords.length === 0) {
      return NextResponse.json(
        { error: "No non-private records are available to generate a shareable story." },
        { status: 400 }
      );
    }

    const planRow = userPlans[0] ?? null;
    const safeInsightIds = new Set(safeInsights.map((i) => i.id));
    const safeCommitments = planRow
      ? planRow.commitments.filter(
          (c) =>
            !c.isPrivate &&
            c.linkedInsightIds.length > 0 &&
            c.linkedInsightIds.every((id) => safeInsightIds.has(id))
        )
      : [];

    const systemInstruction = `You are a warm, crisp editor crafting a privacy-safe, shareable Year-in-Review Story.
Write ONLY from the provided non-private records, safe insights, and safe commitments.
Return strictly valid JSON:
{
  "headline": "memorable headline",
  "subtitle": "one-sentence subtitle",
  "chapters": [
    { "title": "Chapter title", "body": "2-4 vivid sentences", "highlight": "optional short pull-quote" }
  ],
  "turningPoints": ["short turning point summary"],
  "lessonsLearned": ["short lesson learned"],
  "outlook": "encouraging paragraph looking ahead to next year"
}`;

    const generated = await generateStructuredJson<StoryPayload>(
      systemInstruction + lensNote(req),
      JSON.stringify(
        {
          publicRecords: publicRecords.map((r) => ({
            date: r.date,
            source: r.source,
            text: r.text,
          })),
          safeInsights: safeInsights.map((i) => ({
            category: i.category,
            title: i.title,
            summary: i.summary,
          })),
          safeCommitments,
        },
        null,
        2
      ),
      requestedModel
    );

    const storyData = {
      headline: String(generated.headline || "My Year in Review"),
      subtitle: String(generated.subtitle || "Highlights, turning points, and lessons learned."),
      chapters: Array.isArray(generated.chapters) ? generated.chapters : [],
      turningPoints: Array.isArray(generated.turningPoints) ? generated.turningPoints : [],
      lessonsLearned: Array.isArray(generated.lessonsLearned) ? generated.lessonsLearned : [],
      outlook: String(generated.outlook || ""),
      excludedPrivateRecords,
      excludedPrivateInsights,
      // A rewritten story is not published until the user shares it again.
      shareToken: null,
    };

    const existing = await db.select().from(stories).where(eq(stories.userId, user.id));
    if (existing.length > 0) {
      const [updated] = await db
        .update(stories)
        .set({ ...storyData, updatedAt: new Date() })
        .where(eq(stories.userId, user.id))
        .returning();
      return NextResponse.json({
        story: { ...storyData, updatedAt: updated.updatedAt.toISOString() },
      });
    }

    const [created] = await db
      .insert(stories)
      .values({ userId: user.id, ...storyData })
      .returning();

    return NextResponse.json({
      story: { ...storyData, updatedAt: created.updatedAt.toISOString() },
    });
  } catch (err) {
    console.error("Story error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate story." },
      { status: 500 }
    );
  }
}

const chapterSchema = z.object({ index: z.number().int().min(0), isPrivate: z.boolean() });

/** Hides or restores one chapter in the saved story. */
export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = chapterSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid chapter update" }, { status: 400 });
  }

  try {
    const db = getDb();
    const [story] = await db.select().from(stories).where(eq(stories.userId, user.id));
    if (!story?.chapters[parsed.data.index]) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }
    const chapters = story.chapters.map((c, i) =>
      i === parsed.data.index ? { ...c, isPrivate: parsed.data.isPrivate } : c
    );
    await db.update(stories).set({ chapters }).where(eq(stories.userId, user.id));
    return NextResponse.json({ chapters });
  } catch (err) {
    console.error("Update chapter error:", err);
    return NextResponse.json({ error: "Failed to update the chapter." }, { status: 500 });
  }
}
