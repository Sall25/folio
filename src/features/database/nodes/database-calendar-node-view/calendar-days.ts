import type { Page } from "src/types";

/** Local "YYYY-MM-DD" (the same form a cell's `date` carries). */
export function isoDay(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

function parse(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

// A date cell is a string or { start, end? } (see use-calendar-layout.ts).
function range(value: unknown): { start: Date; end: Date } | null {
  if (typeof value === "string") {
    const d = parse(value);
    return d ? { start: d, end: d } : null;
  }
  if (typeof value === "object" && value !== null && "start" in value) {
    const raw = value as { start?: unknown; end?: unknown };
    const start = parse(raw.start);
    if (!start) return null;
    return { start, end: parse(raw.end) ?? start };
  }
  return null;
}

/** One record on one day, and whether its dates run on from the day before
 *  / into the day after (what the phone's connecting line follows). */
export interface DayEntry {
  record: Page;
  before: boolean;
  after: boolean;
}

/**
 * The records on each day of one month, as { "YYYY-MM-DD": entries }. A
 * record that spans several days is on every one of them. Used by the
 * phone's day dots and the day's list, which show days, not bars.
 */
export function recordsByDay(
  records: Page[],
  datePropertyId: string | undefined,
  year: number,
  month: number,
): Map<string, DayEntry[]> {
  const byDay = new Map<string, DayEntry[]>();
  if (!datePropertyId) return byDay;
  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 0);

  for (const record of records) {
    const r = range(record.values?.[datePropertyId]);
    if (!r) continue;
    const from = new Date(
      r.start.getFullYear(),
      r.start.getMonth(),
      r.start.getDate(),
    );
    const to = new Date(r.end.getFullYear(), r.end.getMonth(), r.end.getDate());
    if (to < monthStart || from > monthEnd) continue;
    const day = from < monthStart ? new Date(monthStart) : from;
    const last = to > monthEnd ? monthEnd : to;
    for (; day <= last; day.setDate(day.getDate() + 1)) {
      const key = isoDay(year, month, day.getDate());
      const entry: DayEntry = {
        record,
        before: day > from,
        after: day < to,
      };
      const list = byDay.get(key);
      if (list) list.push(entry);
      else byDay.set(key, [entry]);
    }
  }
  return byDay;
}
