import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { records } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { firstIssue, jsonError, readJson, serverError, unauthorized } from "@/lib/http";
import { normalizeDate } from "@/lib/parser";
import { toRecord } from "@/lib/serialize";

const recordItemSchema = z.object({
  date: z.string().optional().default("Undated"),
  source: z.string().trim().min(1).max(120),
  text: z.string().trim().min(1).max(10000),
  tags: z.array(z.string().trim().max(40)).optional().default([]),
  isPrivate: z.boolean().optional().default(false),
});

const createRecordsSchema = z.object({
  items: z.array(recordItemSchema).min(1).max(500),
});

/** Saves up to 500 records in one INSERT. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const parsed = createRecordsSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonError(firstIssue(parsed.error, "Invalid record payload"), 400);

  try {
    const values = parsed.data.items.map((item) => ({
      userId: user.id,
      date: item.date === "Undated" ? "Undated" : normalizeDate(item.date),
      source: item.source,
      text: item.text,
      tags: item.tags,
      isPrivate: item.isPrivate,
    }));

    const created = await getDb().insert(records).values(values).returning();
    return NextResponse.json({ records: created.map(toRecord) }, { status: 201 });
  } catch (err) {
    return serverError("Create records error", err, "Failed to save records.");
  }
}
