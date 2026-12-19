import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as analyze } from "@/app/api/analyze/route";
import { POST as chat } from "@/app/api/chat/route";
import { POST as challenge } from "@/app/api/insights/[id]/challenge/route";
import { POST as plan } from "@/app/api/plan/route";
import { chatMessages, insights, plans, records } from "@/db/schema";

const rows = new Map<unknown, unknown[]>();
const generate = vi.fn();
const written: unknown[] = [];

vi.mock("@/lib/auth", () => ({ getSessionUser: async () => ({ id: "u" }) }));
vi.mock("@/lib/gemini", () => ({
  isGeminiConfigured: () => true,
  generateStructuredJson: (...args: unknown[]) => generate(...args),
}));
vi.mock("@/db", () => {
  const query = (result: unknown[]) =>
    Object.assign(Promise.resolve(result), {
      orderBy: () => ({ limit: async () => [...result] }),
      limit: async () => result,
      returning: async () => result,
    });
  const saved = (v: object) => ({ id: "new", createdAt: new Date(), updatedAt: new Date(), ...v });
  return {
    getDb: () => ({
      select: () => ({ from: (t: unknown) => ({ where: () => query(rows.get(t) ?? []) }) }),
      insert: () => ({
        values: (v: object | object[]) => {
          written.push(v);
          const returning = async () => [v].flat().map(saved);
          return { returning, onConflictDoUpdate: () => ({ returning }) };
        },
      }),
      update: () => ({ set: (v: object) => ({ where: () => query([saved(v)]) }) }),
      delete: () => ({ where: () => query([]) }),
      batch: async (ops: unknown[]) => Promise.all(ops),
    }),
  };
});

const post = (body: object, cookie = "") =>
  new Request("http://x", { method: "POST", body: JSON.stringify(body), headers: { cookie } });
const record = { id: "r1", date: "2026-03-01", source: "s", text: "Shipped v2", tags: [], isPrivate: false };
const cite = { recordId: "r1", quote: "Shipped v2", source: "made up", date: "1999-01-01" };

beforeEach(() => {
  rows.clear();
  written.length = 0;
  generate.mockReset();
  rows.set(records, [record]);
});

describe("AI routes", () => {
  it("analyze drops uncited insights and caps thin ones at Low", async () => {
    generate.mockResolvedValue({
      insights: [
        { category: "pattern", title: "kept", confidence: "High", evidence: [cite] },
        { category: "pattern", title: "invented", confidence: "High", evidence: [{ recordId: "nope" }] },
      ],
      recordEnergy: [{ recordId: "r1", energy: 9 }],
    });
    const data = await (await analyze(post({}))).json();
    expect(data.insights).toHaveLength(1);
    expect(data.insights[0]).toMatchObject({ title: "kept", confidence: "Low" });
    expect(data.insights[0].evidence[0].date).toBe("2026-03-01");
    expect(data.energy).toEqual({ r1: 2 });
  });

  it("chat sends history oldest first and applies the team lens", async () => {
    rows.set(chatMessages, [
      { role: "assistant", content: "second" },
      { role: "user", content: "first" },
    ]);
    generate.mockResolvedValue({ answer: "a", citations: [cite] });
    await chat(post({ message: "why?" }, "yir_lens=team"));
    const [system, prompt] = generate.mock.calls[0];
    expect(system).toContain("TEAM");
    expect(JSON.parse(prompt).history.map((m: { content: string }) => m.content)).toEqual(["first", "second"]);
  });

  it("challenge keeps old evidence when the model cites nothing real", async () => {
    rows.set(insights, [
      { id: "i", title: "t", summary: "s", confidence: "High", evidence: [cite], evidenceNote: "n" },
    ]);
    generate.mockResolvedValue({ title: "revised", confidence: "High", evidence: [] });
    const res = await challenge(post({ feedback: "not true" }), { params: Promise.resolve({ id: "i" }) });
    expect((await res.json()).insight).toMatchObject({ title: "revised", confidence: "Low", evidence: [cite] });
  });

  it("plan rejects a malformed model reply without saving", async () => {
    rows.set(insights, [{ id: "i" }]);
    generate.mockResolvedValue({ themes: "no" });
    const res = await plan(post({ constraints: { hoursPerWeek: 5 } }));
    expect(res.status).toBe(502);
    expect(written).toEqual([]);
    expect(generate.mock.calls[0][1]).toContain('"hoursPerWeek":5');
  });

  it("plan regeneration keeps private and done flags on repeated titles", async () => {
    rows.set(insights, [{ id: "i" }]);
    rows.set(plans, [
      {
        themes: [{ id: "t", kind: "keep", title: "Deep Work", rationale: "r", linkedInsightIds: ["i"], isPrivate: true }],
        commitments: [{ id: "c", quarter: "Q1", title: "Walk", actionStep: "a", linkedInsightIds: ["i"], done: true }],
      },
    ]);
    generate.mockResolvedValue({
      themes: [{ id: "t1", kind: "keep", title: "deep work", rationale: "r", linkedInsightIds: ["i"] }],
      commitments: [{ id: "c1", quarter: "Q2", title: "walk", actionStep: "a", linkedInsightIds: ["i"] }],
    });
    const { plan: saved } = await (await plan(post({}))).json();
    expect(saved.themes[0].isPrivate).toBe(true);
    expect(saved.commitments[0]).toMatchObject({ done: true, isPrivate: false });
  });
});
