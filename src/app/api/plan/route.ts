import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { insights, plans, stories } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { lensNote } from "@/lib/prompt";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { PlanTheme, QuarterlyCommitment } from "@/lib/types";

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
    const constraints = constraintsSchema.safeParse(body?.constraints ?? {});
    const db = getDb();
    const userInsights = await db
      .select()
      .from(insights)
      .where(eq(insights.userId, user.id));

    if (userInsights.length === 0) {
      return NextResponse.json(
        { error: "Generate insights first before creating your next-year plan." },
        { status: 400 }
      );
    }

    const systemInstruction = `You are a pragmatic personal strategy coach converting Year-in-Review insights into a realistic Next-Year Plan.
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

    const generated = await generateStructuredJson<{
      themes: PlanTheme[];
      commitments: QuarterlyCommitment[];
    }>(
      systemInstruction + lensNote(req),
      JSON.stringify(
        {
          constraints: constraints.success ? constraints.data : {},
          insights: userInsights.map((i) => ({
            id: i.id,
            category: i.category,
            title: i.title,
            summary: i.summary,
            confidence: i.confidence,
            revisionNote: i.revisionNote,
          })),
        },
        null,
        2
      ),
      requestedModel
    );

    const checked = savePlanSchema.safeParse(generated);
    if (!checked.success) {
      return NextResponse.json(
        { error: "The model returned a malformed plan. Try again." },
        { status: 502 }
      );
    }
    const existing = await db.select().from(plans).where(eq(plans.userId, user.id));
    // Keep private flags on items the model produced again under the same title.
    const hidden = new Set(
      [...(existing[0]?.themes ?? []), ...(existing[0]?.commitments ?? [])]
        .filter((item) => item.isPrivate)
        .map((item) => item.title.toLowerCase())
    );
    const keepPrivacy = <T extends { title: string }>(item: T) => ({
      ...item,
      isPrivate: hidden.has(item.title.toLowerCase()),
    });
    const themes = checked.data.themes.map(keepPrivacy);
    const done = new Set(
      (existing[0]?.commitments ?? []).filter((c) => c.done).map((c) => c.title.toLowerCase())
    );
    const commitments = checked.data.commitments.map((c) => ({
      ...keepPrivacy(c),
      done: done.has(c.title.toLowerCase()),
    }));
    if (existing.length > 0) {
      const [updated] = await db
        .update(plans)
        .set({ themes, commitments, updatedAt: new Date() })
        .where(eq(plans.userId, user.id))
        .returning();
      return NextResponse.json({
        plan: {
          themes: updated.themes,
          commitments: updated.commitments,
          updatedAt: updated.updatedAt.toISOString(),
        },
      });
    } else {
      const [created] = await db
        .insert(plans)
        .values({ userId: user.id, themes, commitments })
        .returning();
      return NextResponse.json({
        plan: {
          themes: created.themes,
          commitments: created.commitments,
          updatedAt: created.updatedAt.toISOString(),
        },
      });
    }
  } catch (err) {
    console.error("Generate plan error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate plan." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = savePlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid plan payload" }, { status: 400 });
    }

    const db = getDb();
    const existing = await db.select().from(plans).where(eq(plans.userId, user.id));
    // A saved story may include a commitment that is only now private.
    const wasPrivate = new Set((existing[0]?.commitments ?? []).filter((c) => c.isPrivate).map((c) => c.id));
    const storyDiscarded = parsed.data.commitments.some((c) => c.isPrivate && !wasPrivate.has(c.id));
    if (storyDiscarded) {
      await db.delete(stories).where(eq(stories.userId, user.id));
    }
    if (existing.length > 0) {
      const [updated] = await db
        .update(plans)
        .set({
          themes: parsed.data.themes,
          commitments: parsed.data.commitments,
          updatedAt: new Date(),
        })
        .where(eq(plans.userId, user.id))
        .returning();
      return NextResponse.json({
        storyDiscarded,
        plan: {
          themes: updated.themes,
          commitments: updated.commitments,
          updatedAt: updated.updatedAt.toISOString(),
        },
      });
    }

    const [created] = await db
      .insert(plans)
      .values({
        userId: user.id,
        themes: parsed.data.themes,
        commitments: parsed.data.commitments,
      })
      .returning();

    return NextResponse.json({
      storyDiscarded,
      plan: {
        themes: created.themes,
        commitments: created.commitments,
        updatedAt: created.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("Save plan error:", err);
    return NextResponse.json({ error: "Failed to save plan." }, { status: 500 });
  }
}
