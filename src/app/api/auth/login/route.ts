import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { users } from "@/db/schema";
import { setSessionCookie } from "@/lib/auth";
import { databaseUnavailable, firstIssue, jsonError, readJson, serverError } from "@/lib/http";

const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

const INVALID = "Invalid email or password.";

export async function POST(req: Request) {
  if (!isDatabaseConfigured()) return databaseUnavailable();

  const parsed = loginSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonError(firstIssue(parsed.error, "Invalid credentials"), 400);

  try {
    const [user] = await getDb()
      .select()
      .from(users)
      .where(eq(users.email, parsed.data.email.toLowerCase()))
      .limit(1);

    if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return jsonError(INVALID, 401);
    }

    const authUser = { id: user.id, email: user.email, name: user.name };
    await setSessionCookie(authUser);
    return NextResponse.json({ user: authUser });
  } catch (err) {
    return serverError("Login error", err, "Failed to sign in.");
  }
}
