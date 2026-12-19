import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isDatabaseConfigured } from "@/db";
import { isGeminiConfigured } from "@/lib/gemini";

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({
    user,
    envStatus: {
      hasGeminiKey: isGeminiConfigured(),
      hasDatabase: isDatabaseConfigured(),
    },
  });
}
