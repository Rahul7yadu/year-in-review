import { NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { records, insights, chatMessages, plans, stories } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/gemini";
import { databaseUnavailable, serverError, unauthorized } from "@/lib/http";
import { toInsight, toMessage, toPlan, toRecord, toStory } from "@/lib/serialize";

/** Everything the signed-in user's workspace renders, in one round trip. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isDatabaseConfigured()) return databaseUnavailable();

  try {
    const db = getDb();
    const [userRecords, userInsights, userMessages, [planRow], [storyRow]] = await Promise.all([
      db
        .select()
        .from(records)
        .where(eq(records.userId, user.id))
        .orderBy(desc(records.date), desc(records.createdAt)),
      db.select().from(insights).where(eq(insights.userId, user.id)).orderBy(asc(insights.createdAt)),
      db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.userId, user.id))
        .orderBy(asc(chatMessages.createdAt)),
      db.select().from(plans).where(eq(plans.userId, user.id)).limit(1),
      db.select().from(stories).where(eq(stories.userId, user.id)).limit(1),
    ]);

    return NextResponse.json(
      {
        user,
        records: userRecords.map(toRecord),
        insights: userInsights.map(toInsight),
        messages: userMessages.map(toMessage),
        plan: planRow ? toPlan(planRow) : null,
        story: storyRow ? toStory(storyRow) : null,
        envStatus: { hasGeminiKey: isGeminiConfigured(), hasDatabase: true },
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    return serverError("Workspace GET error", err, "Failed to load workspace.");
  }
}
