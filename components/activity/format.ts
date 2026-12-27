import type { ActivityCopy } from "@/lib/messages-native/activity-copy";
import type { HomeCopy } from "@/lib/messages/copy";
import type { LocalEntry } from "@/lib/offline-sync/db";

/**
 * How Activity says when and what, kept pure so it is tested on its own. Times are 24-hour ("7:55", "18:20"), as on the
 * artboards; day names come from the copy, never from the phone's locale, so the words are the ones reviewed.
 */
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** "9:40", "18:20" */
export const timeLabel = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** "Today", "Yesterday", or "Wednesday, 24 Dec" (with the year when it is another year). */
export function dayLabel(day: Date, words: Pick<ActivityCopy, "yesterday" | "weekdays" | "months" | "dayDate">, today: string, now = new Date()): string {
  const diff = Math.round((startOfDay(now).getTime() - startOfDay(day).getTime()) / 86_400_000);
  if (diff === 0) return today;
  if (diff === 1) return words.yesterday;
  return words.dayDate(words.weekdays[day.getDay()], day.getDate(), words.months[day.getMonth()], day.getFullYear() === now.getFullYear() ? null : day.getFullYear());
}

/** "Today, 26 Dec · 9:40", "Wednesday, 24 Dec · 19:45" */
export function whenLabel(iso: string, words: Pick<ActivityCopy, "yesterday" | "weekdays" | "months" | "dayDate" | "whenLine">, today: string, now = new Date()): string {
  const d = new Date(iso);
  const day = dayLabel(d, words, today, now);
  const withDate = day === today || day === words.yesterday ? `${day}, ${d.getDate()} ${words.months[d.getMonth()]}` : day;
  return words.whenLine(withDate, timeLabel(iso));
}

/**
 * What an entry is called in a row and at the top of its sheet (the Activity artboard): your own words lead ("Rice",
 * "Paid by Chioma"), then the category's name, then "Spent" / "Money in".
 */
export function entryTitle(entry: Pick<LocalEntry, "note" | "counterparty" | "type">, categoryName: string | null, words: Pick<ActivityCopy, "fallbackSpent" | "fallbackIn">): string {
  return entry.note || entry.counterparty || categoryName || (entry.type === "INCOME" ? words.fallbackIn : words.fallbackSpent);
}

/** The words for a period chip. */
export const periodWords = (copy: Pick<HomeCopy, "periodAll" | "periodToday" | "periodWeek" | "periodMonth">) => ({
  ALL: copy.periodAll,
  TODAY: copy.periodToday,
  WEEK: copy.periodWeek,
  MONTH: copy.periodMonth,
});

/** "20 Dec" for a plain day ("2026-12-20"), with the year when it is another year. */
export function shortDayLabel(day: string, words: Pick<ActivityCopy, "months">, now = new Date()): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${words.months[(m ?? 1) - 1] ?? ""}${y !== now.getFullYear() ? ` ${y}` : ""}`;
}

/** "Pick dates" as the summary says it: "20 Dec – 26 Dec", "From 20 Dec". */
export function datesLabel(dates: { from: string | null; to: string | null }, words: Pick<ActivityCopy, "months" | "datesRange">, now = new Date()): string {
  return words.datesRange(dates.from ? shortDayLabel(dates.from, words, now) : null, dates.to ? shortDayLabel(dates.to, words, now) : null);
}
