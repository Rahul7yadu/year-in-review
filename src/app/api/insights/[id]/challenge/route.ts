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
import { firstIssue, geminiUnavailable, jsonError, readJson, serverError, unauthorized } from "@/lib/http";
import { toInsight } from "@/lib/serialize";

const VALID_CONFIDENCE = new Set<ConfidenceLevel>(["High", "Medium", "Low"]);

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
  if (!user) return unauthorized();
  if (!isGeminiConfigured()) return geminiUnavailable();

  const parsed = challengeSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonError(firstIssue(parsed.error, "Invalid challenge"), 400);

  try {
    const { id } = await context.params;
    const db = getDb();
    const [[existing], userRecords] = await Promise.all([
      db
        .select()
        .from(insights)
        .where(and(eq(insights.id, id), eq(insights.userId, user.id)))
        .limit(1),
      db.select().from(records).where(eq(records.userId, user.id)),
    ]);

    if (!existing) return jsonError("Insight not found", 404);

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
        }
      ),
      parsed.data.model
    );

    const evidence = groundCitations(revised.evidence, userRecords, 3);
    const floored = applyConfidenceFloor(
      {
        confidence: VALID_CONFIDENCE.has(revised.confidence) ? revised.confidence : existing.confidence,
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

    return NextResponse.json({ insight: toInsight(updated) });
  } catch (err) {
    return serverError("Challenge insight error", err, "Failed to refine insight.", true);
  }
}
