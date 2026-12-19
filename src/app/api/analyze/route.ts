import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { insights, records } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { fitRecords, lensNote } from "@/lib/prompt";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { ConfidenceLevel, EvidenceCitation, InsightCategory } from "@/lib/types";
import { applyConfidenceFloor, groundCitations } from "@/lib/evidence";
import { computeCoverage } from "@/lib/coverage";
import { geminiUnavailable, jsonError, readJson, requestedModel, serverError, unauthorized } from "@/lib/http";
import { toInsight } from "@/lib/serialize";

const VALID_CATEGORIES = new Set<InsightCategory>(["pattern", "turning_point", "blind_spot"]);
const VALID_CONFIDENCE = new Set<ConfidenceLevel>(["High", "Medium", "Low"]);
const ENERGY_SCORES = [-2, -1, 0, 1, 2] as const;

interface GeneratedInsight {
  category: InsightCategory;
  title: string;
  summary: string;
  confidence: ConfidenceLevel;
  evidence: EvidenceCitation[];
  evidenceNote: string;
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isGeminiConfigured()) return geminiUnavailable();

  try {
    const model = requestedModel(await readJson(req));
    const db = getDb();
    const userRecords = await db
      .select()
      .from(records)
      .where(eq(records.userId, user.id));

    if (userRecords.length === 0) {
      return jsonError("Add at least one record before analyzing your year.", 400);
    }

    const formattedRecords = fitRecords(userRecords.map((r) => ({
      recordId: r.id,
      date: r.date,
      source: r.source,
      text: r.text,
      tags: r.tags,
      isPrivate: r.isPrivate,
    })));

    const systemInstruction = `You are a candid, evidence-based Year-in-Review Analyst.
Analyze ONLY the provided records. Never invent facts or assume unrecorded events.
Return strictly valid JSON with shape:
{
  "recordEnergy": [
    { "recordId": "exact recordId", "energy": -2 }
  ],
  "insights": [
    {
      "category": "pattern" | "turning_point" | "blind_spot",
      "title": "concise title",
      "summary": "2-3 sentence synthesis",
      "confidence": "High" | "Medium" | "Low",
      "evidence": [
        { "recordId": "exact recordId from input", "quote": "exact short quote", "source": "exact source", "date": "exact date" }
      ],
      "evidenceNote": "Plain-language honesty note stating if evidence is thin, ambiguous, or missing."
    }
  ]
}
Produce 2-3 patterns, 2-3 turning points, and 2-3 blind spots.
Every single insight MUST cite 1-3 exact records using their exact recordId, quote, source, and date.
Score every record in "recordEnergy" with an integer from -2 (clearly draining) to 2 (clearly energizing); use 0 when neutral or unclear.
Use the monthly coverage to name gap months rather than guessing what happened in them.
For blind_spot insights, explicitly note where tracking is missing or sparse.`;

    const result = await generateStructuredJson<{
      insights: GeneratedInsight[];
      recordEnergy?: { recordId: string; energy: number }[];
    }>(
      systemInstruction + lensNote(req),
      `Analyze these ${formattedRecords.length} records from the user's year:\n${JSON.stringify(formattedRecords)}\nMonthly coverage: ${JSON.stringify(computeCoverage(userRecords))}`,
      model
    );

    const normalized = (result.insights || []).slice(0, 12).map((item) => ({
      userId: user.id,
      category: VALID_CATEGORIES.has(item.category) ? item.category : "pattern",
      title: String(item.title || "Untitled insight").slice(0, 160),
      summary: String(item.summary || "").slice(0, 1200),
      confidence: VALID_CONFIDENCE.has(item.confidence) ? item.confidence : "Medium",
      evidence: groundCitations(item.evidence, userRecords, 3),
      evidenceNote: String(
        item.evidenceNote || "Based strictly on the currently ingested records."
      ).slice(0, 600),
      revisionNote: null,
    }))
      .filter((item) => item.evidence.length > 0)
      .map((item) => applyConfidenceFloor(item, userRecords));

    // Keep the previous insights when the model returns nothing usable.
    if (normalized.length === 0) {
      return jsonError("The model returned no insights backed by your records. Try again.", 502);
    }

    const knownIds = new Set(userRecords.map((r) => r.id));
    const energy: Record<string, number> = {};
    for (const e of Array.isArray(result.recordEnergy) ? result.recordEnergy : []) {
      if (e && knownIds.has(e.recordId) && Number.isFinite(e.energy)) {
        energy[e.recordId] = Math.max(-2, Math.min(2, Math.round(e.energy)));
      }
    }
    // Stay private across re-analysis: anything citing a previously private record.
    const previous = await db
      .select({ evidence: insights.evidence })
      .from(insights)
      .where(and(eq(insights.userId, user.id), eq(insights.isPrivate, true)));
    const privateRecordIds = new Set(previous.flatMap((i) => i.evidence.map((e) => e.recordId)));
    const values = normalized.map((item) => ({
      ...item,
      isPrivate: item.evidence.some((e) => privateRecordIds.has(e.recordId)),
    }));

    // One transaction, one round trip: energy scores (one UPDATE per distinct score,
    // not per record), then the new insights replace the old ones.
    const energyUpdates = ENERGY_SCORES.flatMap((score) => {
      const ids = Object.keys(energy).filter((id) => energy[id] === score);
      return ids.length === 0
        ? []
        : [
            db
              .update(records)
              .set({ energy: score })
              .where(and(eq(records.userId, user.id), inArray(records.id, ids))),
          ];
    });
    const results = await db.batch([
      db.delete(insights).where(eq(insights.userId, user.id)),
      db.insert(insights).values(values).returning(),
      ...energyUpdates,
    ]);
    const inserted = results[1];

    return NextResponse.json({ energy, insights: inserted.map(toInsight) });
  } catch (err) {
    return serverError("Analyze error", err, "Failed to analyze records.", true);
  }
}
