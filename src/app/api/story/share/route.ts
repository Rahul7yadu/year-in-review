import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { stories } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

async function setToken(shareToken: string | null) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const [updated] = await getDb()
      .update(stories)
      .set({ shareToken })
      .where(eq(stories.userId, user.id))
      .returning({ shareToken: stories.shareToken });
    if (!updated) {
      return NextResponse.json({ error: "Write a story first." }, { status: 404 });
    }
    return NextResponse.json({ shareToken: updated.shareToken });
  } catch (err) {
    console.error("Share story error:", err);
    return NextResponse.json({ error: "Failed to update the share link." }, { status: 500 });
  }
}

/** Publishes the saved story at a new unguessable link. */
export async function POST() {
  return setToken(randomBytes(24).toString("base64url"));
}

/** Revokes the link. */
export async function DELETE() {
  return setToken(null);
}
