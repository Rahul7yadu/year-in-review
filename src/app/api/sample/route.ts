import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { records } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { SAMPLE_YEAR_RECORDS } from "@/lib/sample-data";

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const values = SAMPLE_YEAR_RECORDS.map((item) => ({
      userId: user.id,
      date: item.date,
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
    console.error("Load sample year error:", err);
    return NextResponse.json({ error: "Failed to load sample year." }, { status: 500 });
  }
}
