import { describe, expect, it } from "vitest";
import { computeCoverage } from "@/lib/coverage";
import { applyConfidenceFloor } from "@/lib/evidence";

describe("computeCoverage", () => {
  it("fills gap months, averages energy, and counts undated", () => {
    const c = computeCoverage([
      { date: "2025-12-01", energy: -2 },
      { date: "2025-12-09", energy: -1 },
      { date: "2026-02-01" },
      { date: "Undated", energy: 2 },
    ]);
    expect(c.months.map((m) => m.month)).toEqual(["2025-12", "2026-01", "2026-02"]);
    expect(c.months[0]).toEqual({ month: "2025-12", count: 2, avgEnergy: -1.5 });
    expect(c.months[2].avgEnergy).toBeNull();
    expect(c.gaps).toEqual(["2026-01"]);
    expect(c.undated).toBe(1);
  });

  it("handles no records", () => {
    expect(computeCoverage([])).toEqual({ months: [], gaps: [], undated: 0 });
  });
});

describe("applyConfidenceFloor", () => {
  const records = [{ date: "2026-01-02" }, { date: "2026-02-02" }];
  const cite = (date: string) => ({ quote: "q", source: "s", date });
  const base = { confidence: "High" as const, evidenceNote: "Note." };

  it("caps a single citation at Low", () => {
    const out = applyConfidenceFloor({ ...base, evidence: [cite("2026-01-02")] }, records);
    expect(out.confidence).toBe("Low");
    expect(out.evidenceNote).toContain("only one record");
  });

  it("caps evidence confined to one sparse month", () => {
    const out = applyConfidenceFloor({ ...base, evidence: [cite("2026-01-02"), cite("2026-01-20")] }, records);
    expect(out.confidence).toBe("Low");
  });

  it("leaves evidence spanning months alone", () => {
    const item = { ...base, evidence: [cite("2026-01-02"), cite("2026-02-02")] };
    expect(applyConfidenceFloor(item, records)).toEqual(item);
  });
});
