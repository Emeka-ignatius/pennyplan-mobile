import type { Lang } from "@/lib/messages/messages";

/**
 * Words the light Insights screen needs that `lib/messages` doesn't have yet (the rest, "Spent this week", "Where it
 * went", "These numbers need a connection", …, come from `lib/messages/copy.ts`). Mobile-only for now: each line is to
 * move to the web's `lib/messages`. Same rules: plain, kind, no jargon, no blame (insights-copy.test.ts).
 * Pidgin lines are a first pass and need a native speaker's review before launch.
 */
export interface InsightsCopy {
  /** the Week | Month switch */
  periodGroup: string;
  week: string;
  month: string;
  /** chart titles */
  byDayThisWeek: string;
  byWeekOfMonth: (month: string) => string;
  /** short weekday names under the week bars, Monday first */
  weekdaysShort: readonly string[];
  /** full month names for the month chart title */
  monthNames: readonly string[];
  /** "1–7" under a month bar */
  weekSpan: (from: number, to: number) => string;
  /** read by a screen reader for each bar */
  barSpoken: (label: string, amount: string) => string;
  barNothingYet: (label: string) => string;
  /** "Where it went" link to the matching entries in Activity */
  seeEntries: string;
  /** read by a screen reader for the stacked bar */
  splitSpoken: string;
  /** the tip card's lead-in */
  tipTitle: string;
}

const EN: InsightsCopy = {
  periodGroup: "Period",
  week: "Week",
  month: "Month",
  byDayThisWeek: "This week by day",
  byWeekOfMonth: (month) => `${month} by week`,
  weekdaysShort: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  monthNames: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  weekSpan: (from, to) => `${from}–${to}`,
  barSpoken: (label, amount) => `${label}: ${amount}`,
  barNothingYet: (label) => `${label}: nothing yet`,
  seeEntries: "See these entries",
  splitSpoken: "How your spending was shared out",
  tipTitle: "Penny’s tip.",
};

const PCM: InsightsCopy = {
  periodGroup: "Time",
  week: "Week",
  month: "Month",
  byDayThisWeek: "This week, day by day",
  byWeekOfMonth: (month) => `${month}, week by week`,
  weekdaysShort: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  monthNames: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  weekSpan: (from, to) => `${from}–${to}`,
  barSpoken: (label, amount) => `${label}: ${amount}`,
  barNothingYet: (label) => `${label}: nothing yet`,
  seeEntries: "See these entries",
  splitSpoken: "How you share your spending",
  tipTitle: "Penny advice.",
};

export const insightsCopyEnglish: InsightsCopy = EN;
export const insightsCopy = (lang: Lang): InsightsCopy => (lang === "PCM" ? PCM : EN);
