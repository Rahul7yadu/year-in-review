import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/story/route";
import { insights, plans, records } from "@/db/schema";

const rows = new Map<unknown, unknown[]>();
const generate = vi.fn().mockResolvedValue({ headline: "H" });

vi.mock("@/lib/auth", () => ({ getSessionUser: async () => ({ id: "u" }) }));
vi.mock("@/lib/gemini", () => ({
  isGeminiConfigured: () => true,
  generateStructuredJson: (...args: unknown[]) => generate(...args),
}));
vi.mock("@/db", () => ({
  getDb: () => ({
    select: () => ({
      from: (table: unknown) => ({
        where: () => {
          const result = rows.get(table) ?? [];
          return Object.assign(Promise.resolve(result), { limit: async () => result });
        },
      }),
    }),
    insert: () => ({
      values: (v: object) => ({
        onConflictDoUpdate: () => ({ returning: async () => [{ ...v, updatedAt: new Date() }] }),
      }),
    }),
  }),
}));

describe("POST /api/story", () => {
  it("never sends private or unverifiable content to the model", async () => {
    const insight = (id: string, recordId: string) => ({
      id,
      category: "pattern",
      title: `title-${id}`,
      summary: "s",
      evidence: [{ recordId }],
    });
    const commitment = (title: string, linkedInsightIds: string[]) => ({ title, linkedInsightIds });
    rows.set(records, [
      { id: "pub", isPrivate: false, text: "public-text" },
      { id: "priv", isPrivate: true, text: "secret-text" },
    ]);
    rows.set(insights, [insight("safe", "pub"), insight("locked", "priv"), insight("gone", "deleted")]);
    rows.set(plans, [
      {
        commitments: [
          commitment("keep-me", ["safe"]),
          commitment("unlinked", []),
          commitment("tainted", ["locked"]),
        ],
      },
    ]);

    const res = await POST(new Request("http://x", { method: "POST", body: "{}" }));
    const prompt = generate.mock.calls[0][1] as string;

    expect(prompt).toContain("public-text");
    expect(prompt).toContain("title-safe");
    expect(prompt).toContain("keep-me");
    for (const leaked of ["secret-text", "title-locked", "title-gone", "unlinked", "tainted"]) {
      expect(prompt).not.toContain(leaked);
    }
    expect((await res.json()).story).toMatchObject({
      excludedPrivateRecords: 1,
      excludedPrivateInsights: 2,
    });
  });
});
