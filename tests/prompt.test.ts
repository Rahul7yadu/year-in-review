import { describe, expect, it } from "vitest";
import { parseInputContent } from "@/lib/parser";
import { fitRecords } from "@/lib/prompt";

describe("fitRecords", () => {
  it("stays in budget and keeps every month", () => {
    const rs = Array.from({ length: 100 }, (_, i) => ({
      date: `2026-${i < 98 ? "01" : "02"}-01`,
      text: "x".repeat(1000),
    }));
    const out = fitRecords(rs, 5000);
    expect(out.length).toBeLessThan(30);
    expect(new Set(out.map((r) => r.date.slice(0, 7))).size).toBe(2);
  });
});

describe("CSV column mapping", () => {
  it("uses the chosen columns", () => {
    const { records } = parseInputContent("when,what\n2026-04-02,Ran 5k", "a.csv", { date: 0, text: 1 });
    expect(records).toMatchObject([{ date: "2026-04-02", text: "Ran 5k" }]);
  });
});
