import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { records } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { normalizeDate } from "@/lib/parser";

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

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createRecordsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid record payload" },
        { status: 400 }
      );
    }

    const db = getDb();
    const values = parsed.data.items.map((item) => ({
      userId: user.id,
      date: item.date === "Undated" ? "Undated" : normalizeDate(item.date),
      source: item.source,
      text: item.text,
      tags: item.tags,
      isPrivate: item.isPrivate,
    }));

    const created = await db.insert(records).values(values).returning();
    return NextResponse.json(
      {
        records: created.map((r) => ({
          id: r.id,
          date: r.date,
          source: r.source,
          text: r.text,
          tags: r.tags,
          isPrivate: r.isPrivate,
          createdAt: r.createdAt.toISOString(),
        })),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create records error:", err);
    return NextResponse.json({ error: "Failed to save records." }, { status: 500 });
  }
}
