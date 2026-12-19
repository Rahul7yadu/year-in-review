import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { users } from "@/db/schema";
import { setSessionCookie } from "@/lib/auth";
import { databaseUnavailable, firstIssue, jsonError, readJson, serverError } from "@/lib/http";

const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.string().trim().email("Valid email is required").max(160),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
});

export async function POST(req: Request) {
  if (!isDatabaseConfigured()) return databaseUnavailable();

  const parsed = registerSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonError(firstIssue(parsed.error, "Invalid input"), 400);

  try {
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    // The unique email constraint decides, so two concurrent sign-ups cannot both win.
    const [created] = await getDb()
      .insert(users)
      .values({ name: parsed.data.name, email: parsed.data.email.toLowerCase(), passwordHash })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, email: users.email, name: users.name });

    if (!created) return jsonError("An account with this email already exists.", 409);

    await setSessionCookie(created);
    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    return serverError("Register error", err, "Failed to create account.");
  }
}
