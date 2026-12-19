import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { insights, records } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { ConfidenceLevel, EvidenceCitation, InsightCategory } from "@/lib/types";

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
    const userRecords = await db
      .select()
      .from(records)
      .where(eq(records.userId, user.id));

    if (userRecords.length === 0) {
      return NextResponse.json(
        { error: "Add at least one record before analyzing your year." },
        { status: 400 }
      );
    }

    const formattedRecords = userRecords.map((r) => ({
      recordId: r.id,
      date: r.date,
      source: r.source,
      text: r.text,
      tags: r.tags,
      isPrivate: r.isPrivate,
    }));

    const systemInstruction = `You are a candid, evidence-based Year-in-Review Analyst.
Analyze ONLY the provided records. Never invent facts or assume unrecorded events.
Return strictly valid JSON with shape:
{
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
For blind_spot insights, explicitly note where tracking is missing or sparse.`;

    const result = await generateStructuredJson<{ insights: GeneratedInsight[] }>(
      systemInstruction,
      `Analyze these ${formattedRecords.length} records from the user's year:\n${JSON.stringify(
        formattedRecords,
        null,
        2
      )}`,
      requestedModel
    );

    const validCategories = new Set<InsightCategory>(["pattern", "turning_point", "blind_spot"]);
    const validConfidence = new Set<ConfidenceLevel>(["High", "Medium", "Low"]);
    const normalized = (result.insights || []).slice(0, 12).map((item) => ({
      userId: user.id,
      category: validCategories.has(item.category) ? item.category : "pattern",
      title: String(item.title || "Untitled insight").slice(0, 160),
      summary: String(item.summary || "").slice(0, 1200),
      confidence: validConfidence.has(item.confidence) ? item.confidence : "Medium",
      evidence: Array.isArray(item.evidence) ? item.evidence.slice(0, 3) : [],
      evidenceNote: String(
        item.evidenceNote || "Based strictly on the currently ingested records."
      ).slice(0, 600),
      revisionNote: null,
    }));

    // Replace previous insights for this user
    await db.delete(insights).where(eq(insights.userId, user.id));
    const inserted = await db.insert(insights).values(normalized).returning();

    return NextResponse.json({
      insights: inserted.map((i) => ({
        id: i.id,
        category: i.category,
        title: i.title,
        summary: i.summary,
        confidence: i.confidence,
        evidence: i.evidence,
        evidenceNote: i.evidenceNote,
        revisionNote: i.revisionNote,
        updatedAt: i.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("Analyze error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to analyze records." },
      { status: 500 }
    );
  }
}
