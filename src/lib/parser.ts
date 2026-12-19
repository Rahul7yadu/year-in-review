export interface ParsedRecordInput {
  date: string; // YYYY-MM-DD or "Undated"
  source: string;
  text: string;
  tags: string[];
  isPrivate: boolean;
}

const DATE_PATTERNS = [
  /(\d{4}-\d{2}-\d{2})/,
  /(\d{4}\/\d{2}\/\d{2})/,
  /(\d{4})(\d{2})(\d{2})T\d{6}/, // ICS DTSTART
  /^(\d{4})(\d{2})(\d{2})$/, // ICS all-day DTSTART
];

const WHOLE_DATE =
  /^(?:(?:[a-z]{3},? )?(?:[a-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2} [a-z]{3,9}\.?,? \d{4})(?: [\d:]+(?: ?(?:[ap]m|gmt|utc|[+-]\d{4}))?)?|\d{1,2}\/\d{1,2}\/\d{4})$/i;

/**
 * Converts a date-like string to `YYYY-MM-DD`.
 *
 * @returns `"Undated"` when no date can be read.
 */
export function normalizeDate(raw?: string | null): string {
  if (!raw) return "Undated";
  const trimmed = raw.trim();
  if (!trimmed) return "Undated";

  for (const pattern of DATE_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match) {
      if (match.length === 4) {
        return `${match[1]}-${match[2]}-${match[3]}`;
      }
      return match[1].replace(/\//g, "-");
    }
  }

  // `new Date` accepts free text ("Team of 12" -> 2001-12-01), so only pass it whole date strings.
  if (!WHOLE_DATE.test(trimmed)) return "Undated";
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    if (y >= 2000 && y <= 2100) {
      return `${y}-${m}-${d}`;
    }
  }

  return "Undated";
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function inferPrivacy(text: string, tags: string[]): boolean {
  const lower = text.toLowerCase();
  const hasTag = tags.some((t) => t.toLowerCase() === "private");
  return hasTag || lower.includes("[private]") || lower.includes("#private");
}

function extractInlineTags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_-]+/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

/** Column indexes chosen by the user when header detection misses. */
export interface CsvMapping {
  date?: number;
  text?: number;
}

/** Header cells of a CSV file, for the column mapping dropdowns. */
export function csvHeaders(content: string): string[] {
  const first = content.split(/\r?\n/).find((l) => l.trim());
  return first ? splitCsvLine(first.trim()) : [];
}

export function parseCsv(content: string, sourceLabel: string, mapping: CsvMapping = {}): {
  records: ParsedRecordInput[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { records: [], warnings: ["CSV file is empty."] };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = mapping.date ?? headers.findIndex((h) => h.includes("date") || h.includes("day") || h.includes("start"));
  const textIdx = mapping.text ?? headers.findIndex(
    (h) =>
      h.includes("text") ||
      h.includes("note") ||
      h.includes("summary") ||
      h.includes("event") ||
      h.includes("description") ||
      h.includes("item") ||
      h.includes("activity") ||
      h.includes("title")
  );
  const tagIdx = headers.findIndex((h) => h.includes("tag") || h.includes("category"));
  const privateIdx = headers.findIndex((h) => h.includes("private"));

  const mapped = mapping.date !== undefined || mapping.text !== undefined;
  const hasHeader = mapped || dateIdx !== -1 || textIdx !== -1 || tagIdx !== -1;
  const startRow = hasHeader ? 1 : 0;

  const records: ParsedRecordInput[] = [];
  for (let i = startRow; i < lines.length; i++) {
    try {
      const cols = splitCsvLine(lines[i]);
      if (cols.every((c) => !c)) continue;

      const rawDate = hasHeader && dateIdx !== -1 ? cols[dateIdx] : cols[0];
      const text =
        mapping.text !== undefined
          ? cols[mapping.text] ?? ""
          : hasHeader && textIdx !== -1
          ? cols.filter((_, idx) => idx !== dateIdx && idx !== privateIdx).join(" — ")
          : cols.join(" — ");

      if (!text.trim()) continue;

      const rawTags =
        hasHeader && tagIdx !== -1 && cols[tagIdx]
          ? cols[tagIdx].split(/[;|]/).map((t) => t.trim().toLowerCase()).filter(Boolean)
          : [];
      const tags = Array.from(new Set([...rawTags, ...extractInlineTags(text)]));
      const isPrivate =
        (hasHeader &&
          privateIdx !== -1 &&
          ["true", "yes", "1", "private"].includes((cols[privateIdx] || "").toLowerCase())) ||
        inferPrivacy(text, tags);

      records.push({
        date: normalizeDate(rawDate || text),
        source: sourceLabel,
        text: text.trim(),
        tags,
        isPrivate,
      });
    } catch {
      warnings.push(`Skipped malformed CSV row ${i + 1}.`);
    }
  }

  return { records, warnings };
}

export function parseIcs(content: string, sourceLabel: string): {
  records: ParsedRecordInput[];
  warnings: string[];
} {
  // RFC 5545: a line starting with a space or tab continues the previous line.
  const unfolded = content.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  if (blocks.length === 0) {
    return { records: [], warnings: ["No calendar events (VEVENT) found in .ics file."] };
  }

  const records: ParsedRecordInput[] = [];
  for (const block of blocks) {
    const endIdx = block.search(/END:VEVENT/i);
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const summaryMatch = body.match(/SUMMARY[^:]*:(.+)/i);
    const descMatch = body.match(/DESCRIPTION[^:]*:(.+)/i);
    const dtMatch = body.match(/DTSTART[^:]*:(.+)/i);

    const summary = summaryMatch?.[1]?.trim() || "";
    const desc = descMatch?.[1]?.trim().replace(/\\n/g, " ") || "";
    const text = [summary, desc].filter(Boolean).join(" — ");
    if (!text) continue;

    const tags = Array.from(new Set(["calendar", ...extractInlineTags(text)]));
    records.push({
      date: normalizeDate(dtMatch?.[1]),
      source: sourceLabel,
      text,
      tags,
      isPrivate: inferPrivacy(text, tags),
    });
  }

  return { records, warnings: [] };
}

export function parseJsonRecords(content: string, sourceLabel: string): {
  records: ParsedRecordInput[];
  warnings: string[];
} {
  try {
    const data = JSON.parse(content);
    const arr = Array.isArray(data) ? data : [data];
    const records: ParsedRecordInput[] = [];

    for (const item of arr) {
      if (typeof item === "string" && item.trim()) {
        const tags = extractInlineTags(item);
        records.push({
          date: normalizeDate(item),
          source: sourceLabel,
          text: item.trim(),
          tags,
          isPrivate: inferPrivacy(item, tags),
        });
      } else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const text = String(obj.text ?? obj.note ?? obj.summary ?? obj.title ?? JSON.stringify(obj)).trim();
        if (!text) continue;
        const date = normalizeDate(typeof obj.date === "string" ? obj.date : text);
        const rawTags = Array.isArray(obj.tags)
          ? obj.tags.map((t) => String(t).toLowerCase()).filter(Boolean)
          : [];
        const tags = Array.from(new Set([...rawTags, ...extractInlineTags(text)]));
        const isPrivate = Boolean(obj.isPrivate) || inferPrivacy(text, tags);
        records.push({
          date,
          source: typeof obj.source === "string" && obj.source.trim() ? obj.source.trim() : sourceLabel,
          text,
          tags,
          isPrivate,
        });
      }
    }

    return { records, warnings: [] };
  } catch {
    return { records: [], warnings: ["Invalid JSON format. Check brackets and quotes."] };
  }
}

export function parsePlainText(content: string, sourceLabel: string): {
  records: ParsedRecordInput[];
  warnings: string[];
} {
  const chunks = content
    .split(/(?:\r?\n){2,}|\r?\n(?=\d{4}-\d{2}-\d{2}|\d{4}\/\d{2}\/\d{2}|[-*]\s+\d{4}-\d{2}-\d{2})/)
    .map((c) => c.trim())
    .filter(Boolean);

  const records: ParsedRecordInput[] = [];
  for (const chunk of chunks) {
    const cleaned = chunk.replace(/^[-*]\s+/, "").trim();
    if (!cleaned) continue;
    const tags = extractInlineTags(cleaned);
    records.push({
      date: normalizeDate(cleaned),
      source: sourceLabel,
      text: cleaned,
      tags,
      isPrivate: inferPrivacy(cleaned, tags),
    });
  }

  return {
    records,
    warnings: records.length === 0 ? ["No readable text entries found."] : [],
  };
}

/**
 * Parses pasted text or a file into records. The format is chosen by file
 * extension (`.csv`, `.ics`, `.json`); anything else is read as plain text.
 *
 * @param content Raw file or pasted content.
 * @param filenameOrSource File name, or a source label for pasted text.
 * @returns Parsed records plus human-readable warnings.
 */
export function parseInputContent(
  content: string,
  filenameOrSource: string,
  mapping?: CsvMapping
): { records: ParsedRecordInput[]; warnings: string[] } {
  const lower = filenameOrSource.toLowerCase();
  if (lower.endsWith(".csv")) return parseCsv(content, filenameOrSource, mapping);
  if (lower.endsWith(".ics")) return parseIcs(content, filenameOrSource);
  if (lower.endsWith(".json")) return parseJsonRecords(content, filenameOrSource);
  return parsePlainText(content, filenameOrSource);
}
