import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { insights, stories } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { jsonError, readJson, serverError, unauthorized } from "@/lib/http";

const updateSchema = z.object({ isPrivate: z.boolean() });

/** Locks or unlocks one insight. */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const parsed = updateSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonError("Invalid update payload", 400);

  try {
    const { id } = await context.params;
    const db = getDb();
    const update = db
      .update(insights)
      .set({ isPrivate: parsed.data.isPrivate })
      .where(and(eq(insights.id, id), eq(insights.userId, user.id)))
      .returning({ id: insights.id });
    // A saved story may draw on this insight, so locking it discards the story atomically.
    const [updated] = parsed.data.isPrivate
      ? (await db.batch([update, db.delete(stories).where(eq(stories.userId, user.id))]))[0]
      : await update;

    if (!updated) return jsonError("Insight not found", 404);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("PATCH insight error", err, "Failed to update insight.");
  }
}
