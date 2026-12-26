/**
 * Every TanStack Query key in the app, in one place (same names as the web's `lib/query/keys.ts`). Anything computed
 * from the person's entries sits under "derived": after an entry is sent, one
 * `invalidateQueries({ queryKey: keys.derived })` refreshes all of it.
 */
export const keys = {
  me: ["me"] as const,
  /** app only: GET /v1/app/version (is this build still supported?) */
  appVersion: ["app-version"] as const,
  categories: ["categories"] as const,
  categoryList: ["categories", "list"] as const,
  accounts: ["accounts"] as const,
  whatsapp: ["whatsapp"] as const,
  notificationPrefs: ["notification-prefs"] as const,
  consents: ["consents"] as const,
  derived: ["derived"] as const,
  safeToSpend: ["derived", "safe-to-spend"] as const,
  budgets: ["derived", "budgets"] as const,
  budgetActivity: ["derived", "budget-activity"] as const,
  summary: (period: string) => ["derived", "summary", period] as const,
  weekSummary: ["derived", "summary", "week"] as const,
  /** the business itself (its name and whether it is turned on): a setting, not worked out from entries */
  business: ["business"] as const,
  /** the business's numbers are worked out from entries, so they sit under "derived" and refresh with everything else */
  businessSummary: (period: string) => ["derived", "business", "summary", period] as const,
  businessEntries: (period: string, kind: string | null) => ["derived", "business", "entries", period, kind] as const,
  // home + quick add
  /** GET /v1/habits: the logging streak (worked out from entries, so under "derived") */
  habits: ["derived", "habits"] as const,
  /** app only: reads of the diary on the phone (SQLite, not the API). Invalidate after a save, an Undo or a sync. */
  diary: ["diary"] as const,
  diaryDay: (day: string) => ["diary", "day", day] as const,
};
