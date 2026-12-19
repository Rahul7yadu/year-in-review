import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { chatMessages, insights, records } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { fitRecords, lensNote } from "@/lib/prompt";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { EvidenceCitation } from "@/lib/types";
import { groundCitations } from "@/lib/evidence";
import { computeCoverage } from "@/lib/coverage";
import { firstIssue, geminiUnavailable, jsonError, readJson, serverError, unauthorized } from "@/lib/http";
import { toMessage } from "@/lib/serialize";

const chatSchema = z.object({
  message: z.string().trim().min(1, "Enter a question.").max(2000),
  model: z.string().optional(),
});

/** Prior messages sent to the model so follow-ups like "why?" keep their context. */
const CHAT_HISTORY_TURNS = 10;

interface ChatResponsePayload {
  answer: string;
  citations: EvidenceCitation[];
  evidenceNote: string;
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isGeminiConfigured()) return geminiUnavailable();

  const parsed = chatSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonError(firstIssue(parsed.error, "Invalid message"), 400);

  try {
    const db = getDb();
    const [userRecords, userInsights, recentMessages] = await Promise.all([
      db.select().from(records).where(eq(records.userId, user.id)),
      db.select().from(insights).where(eq(insights.userId, user.id)),
      db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.userId, user.id))
        .orderBy(desc(chatMessages.createdAt))
        .limit(CHAT_HISTORY_TURNS),
    ]);
    // Oldest first, read before the new question is saved.
    const history = recentMessages
      .reverse()
      .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));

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
Use the "history" field (oldest first) to resolve follow-up questions. "monthlyCoverage" gives record counts, gap months, and average energy (-2 draining to 2 energizing); use it for questions about months, and say when a month is too thinly recorded to judge. Cite exact records for claims. If the evidence is thin, missing, or contradictory, state that plainly.
Return strictly valid JSON:
{
  "answer": "clear, direct answer in plain prose",
  "citations": [{ "recordId": "...", "quote": "...", "source": "...", "date": "..." }],
  "evidenceNote": "brief honesty note about evidence strength or gaps"
}`;

    const aiReply = await generateStructuredJson<ChatResponsePayload>(
      systemInstruction + lensNote(req),
      JSON.stringify(
        {
          history,
          monthlyCoverage: computeCoverage(userRecords),
          question: parsed.data.message,
          insights: userInsights.map((i) => ({
            id: i.id,
            category: i.category,
            title: i.title,
            summary: i.summary,
            confidence: i.confidence,
            revisionNote: i.revisionNote,
          })),
          records: fitRecords(userRecords.map((r) => ({
            recordId: r.id,
            date: r.date,
            source: r.source,
            text: r.text,
            isPrivate: r.isPrivate,
            energy: r.energy,
          }))),
        }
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

    return NextResponse.json({ messages: [userMsg, assistantMsg].map(toMessage) });
  } catch (err) {
    return serverError("Chat error", err, "Failed to answer question.", true);
  }
}
