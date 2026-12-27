import { isDay } from "@/components/ui/date-time";
import type { LocalEntry } from "@/lib/offline-sync/db";

/**
 * Activity's search, filters and day groups, as plain functions over the entries read from the phone (tested on their
 * own in filters.test.ts). The same rules as the web's `app/app/activity/_lib/filters.ts`, plus what the mobile design
 * adds: several categories at once and the channel (`accountId`), worked out on the phone (SPEC 13.3 lists the API
 * follow-up for the server side).
 *
 * "Pick dates" (`period: "DATES"`) is a from–to range of whole days on this phone's calendar ("YYYY-MM-DD"): from the
 * first moment of `from` to the last moment of `to`, both days included. Either end may be left open.
 */
export type Period = "ALL" | "TODAY" | "WEEK" | "MONTH" | "DATES";
export type TypeFilter = "ALL" | "EXPENSE" | "INCOME";

export interface Filters {
  period: Period;
  type: TypeFilter;
  categoryIds: string[];
  accountIds: string[];
  query: string;
  /** "Pick dates": the first and last day, "YYYY-MM-DD" (used when `period` is "DATES") */
  from?: string | null;
  to?: string | null;
}

export const NO_FILTERS: Filters = { period: "ALL", type: "ALL", categoryIds: [], accountIds: [], query: "", from: null, to: null };

/** The picked days in order (a range picked backwards is read the right way round); null ends are open. */
export function datesOf(f: Pick<Filters, "from" | "to">): { from: string | null; to: string | null } {
  const from = isDay(f.from) ? f.from : null;
  const to = isDay(f.to) ? f.to : null;
  return from && to && from > to ? { from: to, to: from } : { from, to };
}

const hasPeriod = (f: Filters) => (f.period === "DATES" ? datesOf(f).from !== null || datesOf(f).to !== null : f.period !== "ALL");

/** Anything picked apart from the search words. */
export const pickedCount = (f: Filters) => (hasPeriod(f) ? 1 : 0) + (f.type !== "ALL" ? 1 : 0) + f.categoryIds.length + f.accountIds.length;

export const isFiltering = (f: Filters) => pickedCount(f) > 0 || f.query.trim() !== "";

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Where a period begins on this phone's clock: today at midnight, this Monday, the 1st. Null means no start. */
export function periodStart(period: Period, now = new Date()): Date | null {
  const today = startOfDay(now);
  if (period === "TODAY") return today;
  if (period === "WEEK") {
    const sinceMonday = (today.getDay() + 6) % 7; // Monday = 0
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() - sinceMonday);
  }
  if (period === "MONTH") return new Date(today.getFullYear(), today.getMonth(), 1);
  return null;
}

/** Midnight at the start of a day on this phone's clock, or of a day `after` days later. */
const midnight = (day: string, after = 0) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y!, m! - 1, d! + after).getTime();
};

/** The moments a set of filters keeps, [start, end) in milliseconds; null is open. */
export function periodRange(f: Filters, now = new Date()): { start: number | null; end: number | null } {
  if (f.period === "DATES") {
    const { from, to } = datesOf(f);
    // the last day is kept whole: up to (not including) midnight at the start of the next
    return { start: from ? midnight(from) : null, end: to ? midnight(to, 1) : null };
  }
  return { start: periodStart(f.period, now)?.getTime() ?? null, end: null };
}

type NameOf = (id: string | null | undefined) => string | null;

/** Every word typed must be found somewhere: note, person, category, channel, or the amount ("4500", "₦4,500", "n4500"). */
export function matchesQuery(entry: LocalEntry, query: string, categoryName: string | null, channelName: string | null = null): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = [entry.note, entry.counterparty, categoryName, channelName, String(entry.amountKobo / 100), entry.amountKobo % 100 === 0 ? "" : (entry.amountKobo / 100).toFixed(2)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return words.every((w) => haystack.includes(w.replace(/^₦|^n(?=\d)/, "").replace(/,/g, "")));
}

export function applyFilters(entries: LocalEntry[], f: Filters, categoryName: NameOf, channelName: NameOf = () => null, now = new Date()): LocalEntry[] {
  const { start, end } = periodRange(f, now);
  return entries.filter((e) => {
    if (e.deleted) return false;
    if (start !== null && Date.parse(e.occurredAt) < start) return false;
    if (end !== null && Date.parse(e.occurredAt) >= end) return false;
    if (f.type !== "ALL" && e.type !== f.type) return false;
    if (f.categoryIds.length > 0 && (!e.categoryId || !f.categoryIds.includes(e.categoryId))) return false;
    if (f.accountIds.length > 0 && (!e.accountId || !f.accountIds.includes(e.accountId))) return false;
    return matchesQuery(e, f.query, categoryName(e.categoryId), channelName(e.accountId));
  });
}

export interface Totals {
  spentKobo: number;
  receivedKobo: number;
  count: number;
}

export function summarise(entries: LocalEntry[]): Totals {
  let spentKobo = 0;
  let receivedKobo = 0;
  for (const e of entries) {
    if (e.type === "EXPENSE") spentKobo += e.amountKobo;
    else receivedKobo += e.amountKobo;
  }
  return { spentKobo, receivedKobo, count: entries.length };
}

export interface DayGroup extends Totals {
  /** "2026-12-26", local day */
  key: string;
  /** midnight of that day on this phone's clock */
  day: Date;
  rows: LocalEntry[];
}

export const localDayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Newest day first, each with its own totals. Entries inside a day keep the order they were given in. */
export function groupByDay(entries: LocalEntry[]): DayGroup[] {
  const groups = new Map<string, DayGroup>();
  for (const e of entries) {
    const day = startOfDay(new Date(e.occurredAt));
    const key = localDayKey(day);
    let g = groups.get(key);
    if (!g) {
      g = { key, day, rows: [], spentKobo: 0, receivedKobo: 0, count: 0 };
      groups.set(key, g);
    }
    g.rows.push(e);
    g.count++;
    if (e.type === "EXPENSE") g.spentKobo += e.amountKobo;
    else g.receivedKobo += e.amountKobo;
  }
  return [...groups.values()];
}

/** The ids used most often in the entries, most used first, so the chip row shows only what is useful. */
function mostUsed(entries: LocalEntry[], pick: (e: LocalEntry) => string | null | undefined, limit: number): string[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    const id = pick(e);
    if (!e.deleted && id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);
}

export const categoriesUsed = (entries: LocalEntry[], limit = 12) => mostUsed(entries, (e) => e.categoryId, limit);
export const channelsUsed = (entries: LocalEntry[], limit = 12) => mostUsed(entries, (e) => e.accountId, limit);

/** Adds the id when it is not there, takes it away when it is. */
export const toggle = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Filters named in the address, so a link from Insights opens Activity already filtered: ?period=WEEK&type=EXPENSE&category=cat_food,
 * or ?period=DATES&from=2026-12-01&to=2026-12-14.
 * Anything unrecognised is ignored rather than trusted.
 */
export function filtersFromParams(params: Record<string, string | string[] | undefined>): Filters {
  const one = (name: string) => {
    const v = params[name];
    return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
  };
  const period = one("period");
  const type = one("type");
  const category = one("category");
  const q = one("q");
  const from = one("from");
  const to = one("to");
  const dates = isDay(from) || isDay(to);
  return {
    period: period === "TODAY" || period === "WEEK" || period === "MONTH" ? period : period === "DATES" && dates ? "DATES" : "ALL",
    type: type === "EXPENSE" || type === "INCOME" ? type : "ALL",
    categoryIds: category && ID.test(category) ? [category] : [],
    accountIds: [],
    query: q ? q.slice(0, 100) : "",
    from: period === "DATES" && isDay(from) ? from : null,
    to: period === "DATES" && isDay(to) ? to : null,
  };
}
