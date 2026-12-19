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
import { geminiUnavailable, jsonError, readJson, requestedModel, serverError, unauthorized } from "@/lib/http";
import { toStory } from "@/lib/serialize";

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
  if (!user) return unauthorized();
  if (!isGeminiConfigured()) return geminiUnavailable();

  try {
    const model = requestedModel(await readJson(req));
    const db = getDb();
    const [allRecords, allInsights, [planRow]] = await Promise.all([
      db.select().from(records).where(eq(records.userId, user.id)),
      db.select().from(insights).where(eq(insights.userId, user.id)),
      db.select({ commitments: plans.commitments }).from(plans).where(eq(plans.userId, user.id)).limit(1),
    ]);

    // HARD PRIVACY FILTER: applied before anything is sent to Gemini.
    const { publicRecords, safeInsights } = shareableScope(allRecords, allInsights);
    const excludedPrivateRecords = allRecords.length - publicRecords.length;
    const excludedPrivateInsights = allInsights.length - safeInsights.length;

    if (publicRecords.length === 0) {
      return jsonError("No non-private records are available to generate a shareable story.", 400);
    }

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
        }
      ),
      model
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

    // One statement: insert the user's story or replace the existing one.
    const [saved] = await db
      .insert(stories)
      .values({ userId: user.id, ...storyData })
      .onConflictDoUpdate({ target: stories.userId, set: { ...storyData, updatedAt: new Date() } })
      .returning();

    return NextResponse.json({ story: toStory(saved) });
  } catch (err) {
    return serverError("Story error", err, "Failed to generate story.", true);
  }
}

const chapterSchema = z.object({ index: z.number().int().min(0), isPrivate: z.boolean() });

/** Hides or restores one chapter in the saved story. */
export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const parsed = chapterSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonError("Invalid chapter update", 400);

  try {
    const db = getDb();
    const [story] = await db
      .select({ chapters: stories.chapters })
      .from(stories)
      .where(eq(stories.userId, user.id))
      .limit(1);
    if (!story?.chapters[parsed.data.index]) return jsonError("Chapter not found", 404);
    const chapters = story.chapters.map((c, i) =>
      i === parsed.data.index ? { ...c, isPrivate: parsed.data.isPrivate } : c
    );
    await db.update(stories).set({ chapters }).where(eq(stories.userId, user.id));
    return NextResponse.json({ chapters });
  } catch (err) {
    return serverError("Update chapter error", err, "Failed to update the chapter.");
  }
}
