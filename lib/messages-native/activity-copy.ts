import type { Lang } from "@/lib/messages/messages";

/**
 * Words the Activity screens (list, search, filters, entry detail, edit, delete + Undo) need that `lib/messages` doesn't
 * have yet. Lines that exist there (search placeholder, "Clear filters", "Undo", "Edit entry", …) are used from there.
 * Mobile-only for now: each line is to move to the web's `lib/messages` and come back through `pnpm shared:pull`.
 * Same rules as `lib/messages`: plain, kind, no jargon, no blame (activity-copy.test.ts).
 * Pidgin lines are a first pass and need a native speaker's review before launch.
 */
export interface ActivityCopy {
  /** the line under the filters when nothing is picked */
  allNewestFirst: string;
  /** "This week, Food · ₦16,800 spent · +₦20,000 in" */
  filteredTotals: (picked: string, spent: string, received: string | null) => string;
  /** the chip that opens the filters sheet, and the sheet's title */
  filtersChip: string;
  filtersChipCount: (n: number) => string;
  moreFilters: string;
  /** filters sheet sections */
  showLabel: string;
  periodLabel: string;
  categoriesLabel: string;
  channelsLabel: string;
  clearAll: string;
  showEntries: (n: number) => string;
  /** the search summary card */
  searchMatches: (n: number, query: string) => string;
  searchSpent: (amount: string) => string;
  searchReceived: (amount: string) => string;
  seeInInsights: string;
  /** day headings */
  yesterday: string;
  dayHeading: (day: string, spent: string) => string;
  weekdays: readonly string[];
  months: readonly string[];
  /** "Wednesday, 24 Dec" (a year is added for another year) */
  dayDate: (weekday: string, day: number, month: string, year: number | null) => string;
  /** "Today, 26 Dec · 9:40" */
  whenLine: (day: string, time: string) => string;
  /** the empty diary */
  emptyTitle: string;
  emptyBody: string;
  speakLabel: string;
  tapAndSpeak: string;
  /** a title when an entry has no note, no person and no category name */
  fallbackSpent: string;
  fallbackIn: string;
  /** entry detail rows */
  rowCategory: string;
  rowChannel: string;
  rowWhen: string;
  rowNote: string;
  rowLoggedBy: string;
  rowSync: string;
  syncDone: string;
  syncWaiting: string;
  noChannel: string;
  sources: Record<"MANUAL" | "VOICE" | "WHATSAPP" | "ALERT" | "RECEIPT", string>;
  /** detail sheet, a withdrawal from the business and an entry that pays back a debt */
  twinNote: string;
  debtNote: string;
  /** edit sheet */
  saveChanges: string;
  needAmount: string;
  saveProblem: string;
  /** delete + Undo */
  entryDeleted: (title: string, amount: string) => string;
  deleteProblem: string;
  undoProblem: string;
  /** an entry opened from a link that is no longer on the phone */
  entryGone: string;
  /** the phone's diary could not be read */
  readProblemTitle: string;
  readProblemBody: string;
  /** read by a screen reader for the filter row */
  filtersGroup: string;
  /** the trust line on the detail sheet and the empty diary (the web's onboarding line, which has no Pidgin yet) */
  trustLine: string;
  /** filters sheet, "Pick dates": the chip, the two days, the empty day, and the range in the summary ("20 Dec – 26 Dec") */
  pickDates: string;
  datesFrom: string;
  datesTo: string;
  pickDay: string;
  /** takes one of the two days away */
  dayClear: string;
  datesRange: (from: string | null, to: string | null) => string;
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const EN: ActivityCopy = {
  allNewestFirst: "All entries, newest first",
  filteredTotals: (picked, spent, received) => [picked, `${spent} spent`, received ? `+${received} in` : null].filter(Boolean).join(" · "),
  filtersChip: "Filters",
  filtersChipCount: (n) => `Filters (${n})`,
  moreFilters: "More filters",
  showLabel: "Show",
  periodLabel: "Period",
  categoriesLabel: "Categories",
  channelsLabel: "Channels",
  clearAll: "Clear all",
  showEntries: (n) => (n === 0 ? "Nothing to show yet" : `Show ${n} ${n === 1 ? "entry" : "entries"}`),
  searchMatches: (n, query) => `${n} ${n === 1 ? "entry matches" : "entries match"} “${query}”`,
  searchSpent: (amount) => `${amount} spent`,
  searchReceived: (amount) => `+${amount} in`,
  seeInInsights: "See in Insights",
  yesterday: "Yesterday",
  dayHeading: (day, spent) => `${day} · ${spent}`,
  weekdays: WEEKDAYS_EN,
  months: MONTHS_EN,
  dayDate: (weekday, day, month, year) => `${weekday}, ${day} ${month}${year ? ` ${year}` : ""}`,
  whenLine: (day, time) => `${day} · ${time}`,
  emptyTitle: "Nothing logged yet.",
  emptyBody: "Try saying “bus 300”. It shows up here straight away.",
  speakLabel: "Speak your spend",
  tapAndSpeak: "Tap and speak",
  fallbackSpent: "Spent",
  fallbackIn: "Money in",
  rowCategory: "Category",
  rowChannel: "Channel",
  rowWhen: "When",
  rowNote: "Note",
  rowLoggedBy: "Logged by",
  rowSync: "Sync",
  syncDone: "Saved and synced",
  syncWaiting: "Saved on your phone, waiting to send",
  noChannel: "Not set",
  sources: { MANUAL: "Typed", VOICE: "Voice", WHATSAPP: "WhatsApp", ALERT: "Bank alert", RECEIPT: "Receipt" },
  twinNote: "This entry follows a withdrawal from your business. Change or delete the withdrawal instead.",
  debtNote: "This entry pays back a debt, so its category stays as it is.",
  saveChanges: "Save changes",
  needAmount: "Add an amount, e.g. 4500",
  saveProblem: "We couldn't save that change just now. What you typed is still here. Please try again.",
  entryDeleted: (title, amount) => `Entry deleted · ${title} ${amount}`,
  deleteProblem: "We couldn't delete that just now. Please try again.",
  undoProblem: "We couldn't bring it back just now. Please try again.",
  entryGone: "This entry is no longer on your phone.",
  readProblemTitle: "We couldn't open your entries just now",
  readProblemBody: "They are safe on this phone. Please try again.",
  filtersGroup: "Filters",
  trustLine: "Only you can see your entries.",
  pickDates: "Pick dates",
  datesFrom: "From",
  datesTo: "To",
  pickDay: "Pick a day",
  dayClear: "Clear",
  datesRange: (from, to) => (from && to ? (from === to ? from : `${from} – ${to}`) : from ? `From ${from}` : to ? `Up to ${to}` : "Pick dates"),
};

const PCM: ActivityCopy = {
  allNewestFirst: "All entries, the new ones first",
  filteredTotals: (picked, spent, received) => [picked, `${spent} spend`, received ? `+${received} enter` : null].filter(Boolean).join(" · "),
  filtersChip: "Filters",
  filtersChipCount: (n) => `Filters (${n})`,
  moreFilters: "More filters",
  showLabel: "Show",
  periodLabel: "Time",
  categoriesLabel: "Categories",
  channelsLabel: "Where the money dey",
  clearAll: "Clear all",
  showEntries: (n) => (n === 0 ? "Nothing to show yet" : `Show ${n} ${n === 1 ? "entry" : "entries"}`),
  searchMatches: (n, query) => `${n} ${n === 1 ? "entry" : "entries"} get “${query}”`,
  searchSpent: (amount) => `${amount} spend`,
  searchReceived: (amount) => `+${amount} enter`,
  seeInInsights: "See am for Insights",
  yesterday: "Yesterday",
  dayHeading: (day, spent) => `${day} · ${spent}`,
  weekdays: WEEKDAYS_EN,
  months: MONTHS_EN,
  dayDate: (weekday, day, month, year) => `${weekday}, ${day} ${month}${year ? ` ${year}` : ""}`,
  whenLine: (day, time) => `${day} · ${time}`,
  emptyTitle: "You never write anything yet.",
  emptyBody: "Try talk “bus 300”. E go show here sharp sharp.",
  speakLabel: "Talk wetin you spend",
  tapAndSpeak: "Tap am and talk",
  fallbackSpent: "Spend",
  fallbackIn: "Money wey enter",
  rowCategory: "Category",
  rowChannel: "Where the money dey",
  rowWhen: "When",
  rowNote: "Note",
  rowLoggedBy: "How you write am",
  rowSync: "Sync",
  syncDone: "E don save and sync",
  syncWaiting: "E dey your phone, e dey wait to send",
  noChannel: "You never set am",
  sources: { MANUAL: "Type", VOICE: "Voice", WHATSAPP: "WhatsApp", ALERT: "Bank alert", RECEIPT: "Receipt" },
  twinNote: "This entry follow money wey you comot from your business. Change or delete that one instead.",
  debtNote: "This entry dey pay back debt, so the category go stay as e be.",
  saveChanges: "Save the change",
  needAmount: "Put amount, like 4500",
  saveProblem: "We no fit save that change now. Wetin you type still dey here. Abeg try again.",
  entryDeleted: (title, amount) => `Entry don delete · ${title} ${amount}`,
  deleteProblem: "We no fit delete am now. Abeg try again.",
  undoProblem: "We no fit bring am back now. Abeg try again.",
  entryGone: "This entry no dey your phone again.",
  readProblemTitle: "We no fit open your entries now",
  readProblemBody: "Dem dey safe for this phone. Abeg try again.",
  filtersGroup: "Filters",
  trustLine: "Na only you fit see your entries.",
  pickDates: "Choose dates",
  datesFrom: "From",
  datesTo: "Reach",
  pickDay: "Choose day",
  dayClear: "Comot am",
  datesRange: (from, to) => (from && to ? (from === to ? from : `${from} – ${to}`) : from ? `From ${from}` : to ? `Reach ${to}` : "Choose dates"),
};

export const activityCopyEnglish: ActivityCopy = EN;
export const activityCopy = (lang: Lang): ActivityCopy => (lang === "PCM" ? PCM : EN);
