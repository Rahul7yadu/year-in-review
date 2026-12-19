import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { normalizeDate, parseInputContent } from "@/lib/parser";

describe("normalizeDate", () => {
  it.each([
    ["2026-03-04", "2026-03-04"],
    ["2026/03/04", "2026-03-04"],
    ["20260304T090000Z", "2026-03-04"],
    ["20260304", "2026-03-04"],
    ["March 4, 2026", "2026-03-04"],
    ["4 Mar 2026", "2026-03-04"],
    ["3/4/2026", "2026-03-04"],
  ])("reads %s", (raw, expected) => expect(normalizeDate(raw)).toBe(expected));

  it.each(["", "not-a-date", "Team of 12", "Sprint 5 went well"])("leaves %j undated", (raw) =>
    expect(normalizeDate(raw)).toBe("Undated")
  );
});

describe("parseInputContent", () => {
  it("unfolds ICS lines and reads all-day events", () => {
    const ics =
      "BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20260122\r\nSUMMARY:Leadership off\r\n site\r\nEND:VEVENT";
    expect(parseInputContent(ics, "a.ics").records[0]).toMatchObject({
      date: "2026-01-22",
      text: "Leadership offsite",
    });
  });

  it("splits CRLF paragraphs", () => {
    expect(parseInputContent("first\r\n\r\nsecond", "Notes").records).toHaveLength(2);
  });

  it("locks rows flagged private in CSV", () => {
    const csv = 'date,notes,private\n2026-01-01,"Doctor, visit",true\n2026-01-02,Run,false';
    expect(parseInputContent(csv, "a.csv").records.map((r) => r.isPrivate)).toEqual([true, false]);
  });

  it("locks #private text", () => {
    expect(parseInputContent("2026-01-01 therapy #private", "Notes").records[0].isPrivate).toBe(true);
  });

  it("warns on invalid JSON", () => {
    expect(parseInputContent("{", "a.json").warnings).toHaveLength(1);
  });

  it.each(["calendar-2026.ics", "journal-2026.md", "notes-2026.json", "year-log-2026.csv"])(
    "parses dummy-data/%s",
    (file) => {
      const content = readFileSync(new URL(`../dummy-data/${file}`, import.meta.url), "utf8");
      expect(parseInputContent(content, file).records.length).toBeGreaterThan(0);
    }
  );
});
