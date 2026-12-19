import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { insights, stories } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

const updateSchema = z.object({ isPrivate: z.boolean() });

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = updateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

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

    if (!updated) {
      return NextResponse.json({ error: "Insight not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH insight error:", err);
    return NextResponse.json({ error: "Failed to update insight." }, { status: 500 });
  }
}
