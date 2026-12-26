/**
 * The light Insights screen's sums, kept pure so they are tested on their own (insights-math.test.ts). `breakdown` is the
 * web's (`app/app/insights/_lib/insights.ts`); the bars are the mobile design's: Monday to Sunday with days not reached
 * yet drawn empty (SPEC 13.1 item 20), and a month as weeks 1–7, 8–14, 15–21, 22–28, 29–end.
 */
export interface TopCategory {
  categoryId: string | null;
  name: string;
  spentKobo: number;
  percentOfSpending: number;
}

export interface Segment {
  id: string;
  categoryId: string | null;
  name: string;
  spentKobo: number;
  percent: number;
  isRest: boolean;
}

/** The top categories plus one "everything else" piece, so the pieces always add up to all of the spending. */
export function breakdown(top: TopCategory[], totalExpenseKobo: number): Segment[] {
  if (totalExpenseKobo <= 0) return [];
  const segments: Segment[] = top
    .filter((c) => c.spentKobo > 0)
    .map((c, i) => ({ id: `${c.categoryId ?? "none"}-${i}`, categoryId: c.categoryId, name: c.name, spentKobo: c.spentKobo, percent: (c.spentKobo / totalExpenseKobo) * 100, isRest: false }));
  const named = segments.reduce((sum, s) => sum + s.spentKobo, 0);
  const rest = totalExpenseKobo - named;
  if (rest > 0) segments.push({ id: "rest", categoryId: null, name: "", spentKobo: rest, percent: (rest / totalExpenseKobo) * 100, isRest: true });
  return segments;
}

export interface Bar {
  key: string;
  label: string;
  expenseKobo: number;
  /** today's bar, or the week of the month holding today: drawn orange */
  current: boolean;
  /** a day (or week) not reached yet: drawn as an empty bar */
  future: boolean;
}

/** "2026-12-26" plus some days, by the calendar (no clock, so no time-zone slips). */
export function addDays(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.slice(0, 10).split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}

interface Day {
  date: string;
  expenseKobo: number;
}

const spentOn = (days: Day[]) => {
  const map = new Map<string, number>();
  for (const d of days) map.set(d.date.slice(0, 10), (map.get(d.date.slice(0, 10)) ?? 0) + d.expenseKobo);
  return map;
};

/** Seven bars, Monday first, from the first day of the week the API sent. */
export function weekBars(days: Day[], firstDay: string, todayKey: string, weekdaysShort: readonly string[]): Bar[] {
  const spent = spentOn(days);
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDays(firstDay, i);
    return { key, label: weekdaysShort[i], expenseKobo: spent.get(key) ?? 0, current: key === todayKey, future: key > todayKey };
  });
}

/** Weeks of the month: 1–7, 8–14, 15–21, 22–28, then 29 to the month's last day when there is one. */
export function monthBars(days: Day[], firstDay: string, todayKey: string, span: (from: number, to: number) => string): Bar[] {
  const spent = spentOn(days);
  const [y, m] = firstDay.slice(0, 10).split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthStart = `${firstDay.slice(0, 7)}-01`;
  const bars: Bar[] = [];
  for (let from = 1; from <= lastDay; from += 7) {
    const to = Math.min(from + 6, lastDay);
    const startKey = addDays(monthStart, from - 1);
    const endKey = addDays(monthStart, to - 1);
    let expenseKobo = 0;
    for (let d = from; d <= to; d++) expenseKobo += spent.get(addDays(monthStart, d - 1)) ?? 0;
    bars.push({ key: startKey, label: span(from, to), expenseKobo, current: todayKey >= startKey && todayKey <= endKey, future: startKey > todayKey });
  }
  return bars;
}

/** The height of a bar, in px, out of `max` px: an empty or future bar is a 4 px stub, anything spent at least 6 px. */
export function barHeight(kobo: number, biggest: number, max = 60): number {
  if (kobo <= 0 || biggest <= 0) return 4;
  return Math.max(6, Math.round((kobo / biggest) * max));
}

/** The local day of a moment on this phone, "2026-12-26". */
export const localDayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
