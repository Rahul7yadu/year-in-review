import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { insights, plans, stories } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { geminiUnavailable, jsonError, readJson, requestedModel, serverError, unauthorized } from "@/lib/http";
import { toPlan } from "@/lib/serialize";
import { lensNote } from "@/lib/prompt";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { NextYearPlan } from "@/lib/types";

const constraintsSchema = z.object({
  hoursPerWeek: z.number().min(0).max(168).optional(),
  fixed: z.string().trim().max(1000).optional(),
});

const savePlanSchema = z.object({
  themes: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["keep", "stop", "start"]),
      title: z.string(),
      rationale: z.string(),
      linkedInsightIds: z.array(z.string()),
      isPrivate: z.boolean().optional(),
    })
  ),
  commitments: z.array(
    z.object({
      id: z.string(),
      quarter: z.enum(["Q1", "Q2", "Q3", "Q4"]),
      title: z.string(),
      actionStep: z.string(),
      done: z.boolean().optional(),
      linkedInsightIds: z.array(z.string()),
      isPrivate: z.boolean().optional(),
    })
  ),
});

const SYSTEM_INSTRUCTION = `You are a pragmatic personal strategy coach converting Year-in-Review insights into a realistic Next-Year Plan.
Return strictly valid JSON:
{
  "themes": [
    { "id": "t1", "kind": "keep" | "stop" | "start", "title": "...", "rationale": "...", "linkedInsightIds": ["exact insight id"] }
  ],
  "commitments": [
    { "id": "c1", "quarter": "Q1" | "Q2" | "Q3" | "Q4", "title": "...", "actionStep": "concrete small step", "linkedInsightIds": ["exact insight id"] }
  ]
}
Provide 3-6 themes (at least one keep, one stop, one start) and 3-5 realistic quarterly commitments.
If "constraints" are given, the commitments must fit within those weekly hours in total and must not clash with the fixed commitments.
Every theme and commitment MUST link back to at least one exact insight id from the input.`;

type PlanContent = Pick<NextYearPlan, "themes" | "commitments">;

/** Inserts or replaces the user's single plan row in one statement. */
async function savePlan(userId: string, plan: PlanContent) {
  const [saved] = await getDb()
    .insert(plans)
    .values({ userId, ...plan })
    .onConflictDoUpdate({ target: plans.userId, set: { ...plan, updatedAt: new Date() } })
    .returning();
  return toPlan(saved);
}

/**
 * Carries user state from the previous plan onto items the model produced again
 * under the same title: private flags on themes and commitments, done on commitments.
 */
function carryOver(previous: PlanContent | undefined, next: PlanContent): PlanContent {
  const key = (item: { title: string }) => item.title.toLowerCase();
  const hidden = new Set(
    [...(previous?.themes ?? []), ...(previous?.commitments ?? [])].filter((i) => i.isPrivate).map(key)
  );
  const done = new Set((previous?.commitments ?? []).filter((c) => c.done).map(key));
  return {
    themes: next.themes.map((t) => ({ ...t, isPrivate: hidden.has(key(t)) })),
    commitments: next.commitments.map((c) => ({
      ...c,
      isPrivate: hidden.has(key(c)),
      done: done.has(key(c)),
    })),
  };
}

/** Generates a plan from the user's insights. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isGeminiConfigured()) return geminiUnavailable();

  try {
    const body = await readJson(req);
    const constraints = constraintsSchema.safeParse(body.constraints ?? {});
    const db = getDb();
    const [userInsights, [existing]] = await Promise.all([
      db.select().from(insights).where(eq(insights.userId, user.id)),
      db.select().from(plans).where(eq(plans.userId, user.id)).limit(1),
    ]);

    if (userInsights.length === 0) {
      return jsonError("Generate insights first before creating your next-year plan.", 400);
    }

    const generated = await generateStructuredJson<PlanContent>(
      SYSTEM_INSTRUCTION + lensNote(req),
      JSON.stringify({
        constraints: constraints.success ? constraints.data : {},
        insights: userInsights.map((i) => ({
          id: i.id,
          category: i.category,
          title: i.title,
          summary: i.summary,
          confidence: i.confidence,
          revisionNote: i.revisionNote,
        })),
      }),
      requestedModel(body)
    );

    const checked = savePlanSchema.safeParse(generated);
    if (!checked.success) {
      return jsonError("The model returned a malformed plan. Try again.", 502);
    }

    return NextResponse.json({ plan: await savePlan(user.id, carryOver(existing, checked.data)) });
  } catch (err) {
    return serverError("Generate plan error", err, "Failed to generate plan.", true);
  }
}

/** Saves the user's edits to the plan. */
export async function PUT(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const parsed = savePlanSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonError("Invalid plan payload", 400);

  try {
    const db = getDb();
    const [existing] = await db
      .select({ commitments: plans.commitments })
      .from(plans)
      .where(eq(plans.userId, user.id))
      .limit(1);
    // A saved story may include a commitment that is only now private.
    const wasPrivate = new Set((existing?.commitments ?? []).filter((c) => c.isPrivate).map((c) => c.id));
    const storyDiscarded = parsed.data.commitments.some((c) => c.isPrivate && !wasPrivate.has(c.id));
    if (storyDiscarded) {
      await db.delete(stories).where(eq(stories.userId, user.id));
    }

    return NextResponse.json({ storyDiscarded, plan: await savePlan(user.id, parsed.data) });
  } catch (err) {
    return serverError("Save plan error", err, "Failed to save plan.");
  }
}
