import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { records, stories } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

const updateSchema = z.object({
  isPrivate: z.boolean().optional(),
  tags: z.array(z.string().trim().max(40)).optional(),
  text: z.string().trim().min(1).max(10000).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
    }

    const db = getDb();
    const update = db
      .update(records)
      .set(parsed.data)
      .where(and(eq(records.id, id), eq(records.userId, user.id)))
      .returning();
    // A saved story may quote the record, so locking a record discards the story atomically.
    const [updated] = parsed.data.isPrivate
      ? (await db.batch([update, db.delete(stories).where(eq(stories.userId, user.id))]))[0]
      : await update;

    if (!updated) {
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }

    return NextResponse.json({
      record: {
        id: updated.id,
        date: updated.date,
        source: updated.source,
        text: updated.text,
        tags: updated.tags,
        isPrivate: updated.isPrivate,
        energy: updated.energy,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("PATCH record error:", err);
    return NextResponse.json({ error: "Failed to update record." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const db = getDb();
    // A saved (possibly shared) story may quote the record, so discard it too.
    const [[deleted]] = await db.batch([
      db
        .delete(records)
        .where(and(eq(records.id, id), eq(records.userId, user.id)))
        .returning({ id: records.id }),
      db.delete(stories).where(eq(stories.userId, user.id)),
    ]);

    if (!deleted) {
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE record error:", err);
    return NextResponse.json({ error: "Failed to delete record." }, { status: 500 });
  }
}
