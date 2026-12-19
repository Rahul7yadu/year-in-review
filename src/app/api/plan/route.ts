import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { insights, plans } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { PlanTheme, QuarterlyCommitment } from "@/lib/types";

const savePlanSchema = z.object({
  themes: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["keep", "stop", "start"]),
      title: z.string(),
      rationale: z.string(),
      linkedInsightIds: z.array(z.string()),
    })
  ),
  commitments: z.array(
    z.object({
      id: z.string(),
      quarter: z.enum(["Q1", "Q2", "Q3", "Q4"]),
      title: z.string(),
      actionStep: z.string(),
      linkedInsightIds: z.array(z.string()),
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
Every theme and commitment MUST link back to at least one exact insight id from the input.`;

    const generated = await generateStructuredJson<{
      themes: PlanTheme[];
      commitments: QuarterlyCommitment[];
    }>(
      systemInstruction,
      JSON.stringify(
        {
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
    const { themes, commitments } = checked.data;

    const existing = await db.select().from(plans).where(eq(plans.userId, user.id));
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
