import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { insights, records } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { fitRecords, lensNote } from "@/lib/prompt";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { ConfidenceLevel, EvidenceCitation } from "@/lib/types";
import { applyConfidenceFloor, groundCitations } from "@/lib/evidence";

const challengeSchema = z.object({
  feedback: z.string().trim().min(2, "Enter your feedback or challenge.").max(1000),
  model: z.string().optional(),
});

interface RevisedInsightPayload {
  title: string;
  summary: string;
  confidence: ConfidenceLevel;
  evidence: EvidenceCitation[];
  evidenceNote: string;
  revisionNote: string;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const body = await req.json();
    const parsed = challengeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid challenge" },
        { status: 400 }
      );
    }

    const db = getDb();
    const [existing] = await db
      .select()
      .from(insights)
      .where(and(eq(insights.id, id), eq(insights.userId, user.id)));

    if (!existing) {
      return NextResponse.json({ error: "Insight not found" }, { status: 404 });
    }

    const userRecords = await db
      .select()
      .from(records)
      .where(eq(records.userId, user.id));

    const formattedRecords = fitRecords(userRecords.map((r) => ({
      recordId: r.id,
      date: r.date,
      source: r.source,
      text: r.text,
      isPrivate: r.isPrivate,
    })));

    const systemInstruction = `You are a candid Year-in-Review Analyst re-evaluating an existing insight in light of the user's pushback.
Re-check the actual records honestly. Do not blindly agree if the evidence contradicts the user, and do not stubbornly defend an overstated claim if the evidence is thin.
Return strictly valid JSON:
{
  "title": "updated concise title",
  "summary": "updated 2-3 sentence summary",
  "confidence": "High" | "Medium" | "Low",
  "evidence": [{ "recordId": "...", "quote": "...", "source": "...", "date": "..." }],
  "evidenceNote": "plain-language honesty note",
  "revisionNote": "1 short sentence starting with 'Revised based on your feedback:' explaining what changed and why"
}`;

    const revised = await generateStructuredJson<RevisedInsightPayload>(
      systemInstruction + lensNote(req),
      JSON.stringify(
        {
          currentInsight: {
            category: existing.category,
            title: existing.title,
            summary: existing.summary,
            confidence: existing.confidence,
            evidence: existing.evidence,
            evidenceNote: existing.evidenceNote,
          },
          userChallenge: parsed.data.feedback,
          records: formattedRecords,
        },
        null,
        2
      ),
      parsed.data.model
    );

    const validConfidence = new Set<ConfidenceLevel>(["High", "Medium", "Low"]);
    const evidence = groundCitations(revised.evidence, userRecords, 3);
    const floored = applyConfidenceFloor(
      {
        confidence: validConfidence.has(revised.confidence) ? revised.confidence : existing.confidence,
        evidence: evidence.length > 0 ? evidence : existing.evidence,
        evidenceNote: String(revised.evidenceNote || existing.evidenceNote).slice(0, 600),
      },
      userRecords
    );
    const [updated] = await db
      .update(insights)
      .set({
        title: String(revised.title || existing.title).slice(0, 160),
        summary: String(revised.summary || existing.summary).slice(0, 1200),
        ...floored,
        revisionNote: String(
          revised.revisionNote || "Revised based on your feedback."
        ).slice(0, 400),
        updatedAt: new Date(),
      })
      .where(and(eq(insights.id, id), eq(insights.userId, user.id)))
      .returning();

    return NextResponse.json({
      insight: {
        id: updated.id,
        category: updated.category,
        title: updated.title,
        summary: updated.summary,
        confidence: updated.confidence,
        evidence: updated.evidence,
        evidenceNote: updated.evidenceNote,
        revisionNote: updated.revisionNote,
        isPrivate: updated.isPrivate,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("Challenge insight error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to refine insight." },
      { status: 500 }
    );
  }
}
