import { describe, expect, it } from "vitest";
import { groundCitations, isInsightShareable } from "@/lib/evidence";

const records = [{ id: "a", date: "2026-01-01", source: "Journal", text: "Ran 5k by the lake" }];

describe("groundCitations", () => {
  it("drops unknown ids and takes source and date from the record", () => {
    const out = groundCitations(
      [null, { recordId: "zzz", quote: "x" }, { recordId: "a", quote: "5k", source: "fake", date: "1999" }],
      records,
      3
    );
    expect(out).toEqual([{ recordId: "a", quote: "5k", source: "Journal", date: "2026-01-01" }]);
  });

  it("replaces an invented quote", () => {
    const [citation] = groundCitations([{ recordId: "a", quote: "Ran a marathon" }], records, 3);
    expect(citation.quote).toBe("Ran 5k by the lake");
  });
});

describe("isInsightShareable", () => {
  const cite = (recordId?: string) => ({ recordId, quote: "q", source: "s", date: "d" });
  const publicIds = new Set(["a"]);

  it("accepts all-public evidence", () => {
    expect(isInsightShareable([cite("a")], publicIds)).toBe(true);
  });

  it.each([[[]], [[cite()]], [[cite("a"), cite("private-or-deleted")]]])("rejects %j", (evidence) => {
    expect(isInsightShareable(evidence, publicIds)).toBe(false);
  });
});
