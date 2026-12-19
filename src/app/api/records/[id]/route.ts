import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { records, stories } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { jsonError, readJson, serverError, unauthorized } from "@/lib/http";
import { toRecord } from "@/lib/serialize";

type Params = { params: Promise<{ id: string }> };

const updateSchema = z.object({
  isPrivate: z.boolean().optional(),
  tags: z.array(z.string().trim().max(40)).optional(),
  text: z.string().trim().min(1).max(10000).optional(),
});

export async function PATCH(req: Request, context: Params) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const parsed = updateSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonError("Invalid update payload", 400);

  try {
    const { id } = await context.params;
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

    if (!updated) return jsonError("Record not found", 404);
    return NextResponse.json({ record: toRecord(updated) });
  } catch (err) {
    return serverError("PATCH record error", err, "Failed to update record.");
  }
}

export async function DELETE(_req: Request, context: Params) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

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

    if (!deleted) return jsonError("Record not found", 404);
    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    return serverError("DELETE record error", err, "Failed to delete record.");
  }
}
