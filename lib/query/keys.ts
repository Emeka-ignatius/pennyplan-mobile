/**
 * Every TanStack Query key in the app, in one place (same names as the web's `lib/query/keys.ts`). Anything computed
 * from the person's entries sits under "derived": after an entry is sent, one
 * `invalidateQueries({ queryKey: keys.derived })` refreshes all of it.
 */
export const keys = {
  me: ["me"] as const,
  /** app only: GET /v1/app/version (is this build still supported?) */
  appVersion: ["app-version"] as const,
  /** GET /v1/categories: the API's rows as sent, ONE shape (`lib/queries/lookups.ts`); screens take views of it with `select` */
  categories: ["categories"] as const,
  categoryList: ["categories", "list"] as const,
  /** GET /v1/accounts: the API's rows as sent, archived ones too, ONE shape (`lib/queries/lookups.ts`); views with `select` */
  accounts: ["accounts"] as const,
  /** app only: the category and channel names saved on the phone (`loadLookups`), shown when the API cannot answer */
  savedLookups: ["saved-lookups"] as const,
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
  // activity + insights
  /** app only: the entries read from the phone's diary for Activity (not the API); under "derived" so a sync refreshes them */
  activityEntries: (scope: string, limit: number) => ["derived", "activity", "entries", scope, limit] as const,
  /** app only: one entry from the phone's diary, for the entry sheet */
  activityEntry: (id: string) => ["derived", "activity", "entry", id] as const,
  /** GET /v1/insights/weekly (same name as the web) */
  weeklyDigest: ["derived", "weekly-digest"] as const,
  // home + quick add
  /** GET /v1/habits: the logging streak (worked out from entries, so under "derived") */
  habits: ["derived", "habits"] as const,
  /** app only: reads of the diary on the phone (SQLite, not the API). Invalidate after a save, an Undo or a sync. */
  diary: ["diary"] as const,
  diaryDay: (day: string) => ["diary", "day", day] as const,
  /** app only: what waits to send or was refused, read from the phone's outbox (Home's "needs a look" card, Settings › On this phone) */
  onThisPhone: ["diary", "on-this-phone"] as const,
  // budgets + debts
  /** app only: every debt read from the phone's diary (not the API); under "derived" so a sync refreshes it */
  debts: ["derived", "debts"] as const,
  /** app only: one debt and its repayments from the phone's diary */
  debt: (id: string) => ["derived", "debts", id] as const,
  /** app only: the channel used last, saved on the phone (`loadLastAccount`); under "diary" so a save's refresh reads it again */
  lastAccount: ["diary", "last-account"] as const,
  // business
  /** app only: what the phone last heard about the business (`savedBusiness`), so the business screens open with no signal */
  savedBusiness: ["saved-business"] as const,
};
