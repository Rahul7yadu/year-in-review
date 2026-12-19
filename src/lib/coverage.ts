export interface MonthCoverage {
  /** `YYYY-MM` */
  month: string;
  count: number;
  /** Mean of scored records, -2 (draining) to 2 (energizing). `null` when none are scored. */
  avgEnergy: number | null;
}

export interface Coverage {
  /** Every month from the first to the last dated record, including empty ones. */
  months: MonthCoverage[];
  /** Months inside that span with no records. */
  gaps: string[];
  undated: number;
}

export function monthOf(date: string): string | null {
  return /^\d{4}-\d{2}/.test(date) ? date.slice(0, 7) : null;
}

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** Summarizes how well each month is recorded and how it felt. */
export function computeCoverage(records: { date: string; energy?: number | null }[]): Coverage {
  const byMonth = new Map<string, { count: number; sum: number; scored: number }>();
  let undated = 0;
  for (const r of records) {
    const month = monthOf(r.date);
    if (!month) {
      undated++;
      continue;
    }
    const entry = byMonth.get(month) ?? { count: 0, sum: 0, scored: 0 };
    entry.count++;
    if (typeof r.energy === "number") {
      entry.sum += r.energy;
      entry.scored++;
    }
    byMonth.set(month, entry);
  }

  const keys = [...byMonth.keys()].sort();
  const months: MonthCoverage[] = [];
  // Capped so one mistyped year cannot produce thousands of empty months.
  for (let m = keys[0]; m && m <= keys[keys.length - 1] && months.length < 60; m = nextMonth(m)) {
    const e = byMonth.get(m);
    months.push({
      month: m,
      count: e?.count ?? 0,
      avgEnergy: e?.scored ? Math.round((e.sum / e.scored) * 10) / 10 : null,
    });
  }

  return { months, gaps: months.filter((m) => m.count === 0).map((m) => m.month), undated };
}
