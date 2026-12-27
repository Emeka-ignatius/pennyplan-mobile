/**
 * Plain days and clock times for the date and time fields, the way the web keeps them:
 * - a **day** is "YYYY-MM-DD" on this phone's own calendar (the web's `dayKey` in `app/app/_lib/add/when.ts`), never a UTC
 *   date, so 11pm in Lagos is still today and never tomorrow;
 * - a **clock time** is "HH:MM", 24-hour (what `<input type="time">` saves on the web, e.g. "19:30").
 * Kept pure so they are tested on their own (date-time.test.ts).
 */
const pad = (n: number) => String(n).padStart(2, "0");

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "2026-12-26" for a moment, on this phone's calendar. */
export const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const isDay = (s: string | null | undefined): s is string => {
  if (!s) return false;
  const m = DAY.exec(s);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dayKey(d) === s; // "2026-02-30" is not a day
};

/**
 * The day as a moment at **noon** on this phone's clock: what the Android dialog is opened on. Noon, not midnight, so no
 * time-zone shift in the native dialog can move it to the day before or after.
 */
export function dateOfDay(day: string): Date {
  const m = DAY.exec(day);
  if (!m) return new Date(NaN);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
}

/** Today's day, or the day `offset` days from it ("2026-12-27" for +1). */
export const todayKey = (offset = 0, now: Date = new Date()): string => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));

/** Days compare as text ("2026-12-01" < "2026-12-26"). */
export function clampDay(day: string, min?: string | null, max?: string | null): string {
  if (min && day < min) return min;
  if (max && day > max) return max;
  return day;
}

export const isClock = (s: string | null | undefined): s is string => !!s && CLOCK.test(s);

/** "19:30" for a moment's clock time. */
export const clockOf = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Today at that clock time: what the Android time dialog is opened on. */
export function dateOfClock(time: string, now: Date = new Date()): Date {
  const m = CLOCK.exec(time);
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  if (m) d.setHours(Number(m[1]), Number(m[2]));
  return d;
}

/** Clock times compare as text too ("08:00" <= "19:30" <= "21:00"). */
export const clockInRange = (time: string, min?: string | null, max?: string | null): boolean => (!min || time >= min) && (!max || time <= max);

/**
 * An entry moved to another day keeps its time of day; a moment that would be in the future becomes now (the web never
 * saves an entry in the future either). The same day gives back the moment unchanged.
 */
export function momentOnDay(iso: string, day: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime()) || !isDay(day)) return iso;
  if (dayKey(at) === day) return iso;
  const d = dateOfDay(day);
  d.setHours(at.getHours(), at.getMinutes(), at.getSeconds(), at.getMilliseconds());
  return d.getTime() > now.getTime() ? now.toISOString() : d.toISOString();
}
