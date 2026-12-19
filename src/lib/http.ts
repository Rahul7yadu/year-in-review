import { NextResponse } from "next/server";

/** JSON error body every route returns: `{ error }`. */
export function jsonError(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

export const unauthorized = () => jsonError("Unauthorized", 401);

export const geminiUnavailable = () =>
  jsonError("GEMINI_API_KEY is not configured in .env.local.", 503);

export const databaseUnavailable = () =>
  jsonError("DATABASE_URL is not configured in .env.local.", 503);

/** First zod issue message, or `fallback`. */
export function firstIssue(error: { issues: { message: string }[] }, fallback: string): string {
  return error.issues[0]?.message || fallback;
}

/** Reads a JSON body; a missing or malformed body becomes `{}`. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const body: unknown = await req.json().catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
}

/** The optional `model` field AI routes accept. */
export function requestedModel(body: Record<string, unknown>): string | undefined {
  return typeof body.model === "string" ? body.model : undefined;
}

/**
 * Logs `err` under `label` and returns a 500.
 * With `expose`, the error's message reaches the client (AI routes use it to surface
 * provider errors such as rate limits); otherwise only `fallback` does.
 */
export function serverError(label: string, err: unknown, fallback: string, expose = false): NextResponse {
  console.error(`${label}:`, err);
  return jsonError(expose && err instanceof Error ? err.message : fallback, 500);
}
