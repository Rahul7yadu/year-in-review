import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { chatMessages, insights, records } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { EvidenceCitation } from "@/lib/types";
import { groundCitations } from "@/lib/evidence";

const chatSchema = z.object({
  message: z.string().trim().min(1, "Enter a question.").max(2000),
  model: z.string().optional(),
});

interface ChatResponsePayload {
  answer: string;
  citations: EvidenceCitation[];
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
    const body = await req.json();
    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid message" },
        { status: 400 }
      );
    }

    const db = getDb();
    const [userRecords, userInsights] = await Promise.all([
      db.select().from(records).where(eq(records.userId, user.id)),
      db.select().from(insights).where(eq(insights.userId, user.id)),
    ]);

    const [userMsg] = await db
      .insert(chatMessages)
      .values({
        userId: user.id,
        role: "user",
        content: parsed.data.message,
        citations: [],
      })
      .returning();

    const systemInstruction = `You are a grounded Year-in-Review Analyst answering questions strictly from the user's records and current insights.
Cite exact records for claims. If the evidence is thin, missing, or contradictory, state that plainly.
Return strictly valid JSON:
{
  "answer": "clear, direct answer in plain prose",
  "citations": [{ "recordId": "...", "quote": "...", "source": "...", "date": "..." }],
  "evidenceNote": "brief honesty note about evidence strength or gaps"
}`;

    const aiReply = await generateStructuredJson<ChatResponsePayload>(
      systemInstruction,
      JSON.stringify(
        {
          question: parsed.data.message,
          insights: userInsights.map((i) => ({
            id: i.id,
            category: i.category,
            title: i.title,
            summary: i.summary,
            confidence: i.confidence,
            revisionNote: i.revisionNote,
          })),
          records: userRecords.map((r) => ({
            recordId: r.id,
            date: r.date,
            source: r.source,
            text: r.text,
            isPrivate: r.isPrivate,
          })),
        },
        null,
        2
      ),
      parsed.data.model
    );

    const [assistantMsg] = await db
      .insert(chatMessages)
      .values({
        userId: user.id,
        role: "assistant",
        content: String(aiReply.answer || "I couldn't find enough evidence to answer that."),
        citations: groundCitations(aiReply.citations, userRecords, 4),
        evidenceNote: String(aiReply.evidenceNote || ""),
      })
      .returning();

    return NextResponse.json({
      messages: [
        {
          id: userMsg.id,
          role: userMsg.role,
          content: userMsg.content,
          citations: userMsg.citations,
          evidenceNote: userMsg.evidenceNote,
          createdAt: userMsg.createdAt.toISOString(),
        },
        {
          id: assistantMsg.id,
          role: assistantMsg.role,
          content: assistantMsg.content,
          citations: assistantMsg.citations,
          evidenceNote: assistantMsg.evidenceNote,
          createdAt: assistantMsg.createdAt.toISOString(),
        },
      ],
    });
  } catch (err) {
    console.error("Chat error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to answer question." },
      { status: 500 }
    );
  }
}
