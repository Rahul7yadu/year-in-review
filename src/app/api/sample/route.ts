import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { records } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { serverError, unauthorized } from "@/lib/http";
import { SAMPLE_YEAR_RECORDS } from "@/lib/sample-data";
import { toRecord } from "@/lib/serialize";

/** Loads the demo year into the signed-in user's records. */
export async function POST() {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  try {
    const values = SAMPLE_YEAR_RECORDS.map((item) => ({ ...item, userId: user.id }));
    const created = await getDb().insert(records).values(values).returning();
    return NextResponse.json({ records: created.map(toRecord) }, { status: 201 });
  } catch (err) {
    return serverError("Load sample year error", err, "Failed to load sample year.");
  }
}
