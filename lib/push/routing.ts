/**
 * Where a tap on a notice opens the app. Pure, so it is tested without a phone.
 *
 * The API sends (penny-plan-backend `expo-pusher.ts`, `messages.ts` `APP_LINK`): `data.deepLink` as a `pennyplan://`
 * link, `data.url` as a web path, `data.kind`, and the daily reminder with category `log-spend` and its "Log a spend"
 * button. Only the places listed here are ever opened: a notice can never send the app to a screen we did not choose.
 * Anything unknown opens Home.
 */
export const LOG_SPEND_CATEGORY = "log-spend";
/** the "Log a spend" button's id (the same as its category) */
export const LOG_SPEND_ACTION = "log-spend";

export type PushHref = "/add" | "/budgets" | "/insights" | "/debts" | "/settings/reminders" | "/home";

/** `pennyplan://<path>` -> the screen */
const APP_LINKS: Record<string, PushHref> = {
  add: "/add",
  budgets: "/budgets",
  insights: "/insights",
  debts: "/debts",
  "settings/notifications": "/settings/reminders",
  "settings/reminders": "/settings/reminders",
  home: "/home",
};

/** the web path in `data.url` -> the same screen (an older API, or a notice without `deepLink`) */
const WEB_PATHS: Record<string, PushHref> = {
  "/app?sheet=add": "/add",
  "/app/budgets": "/budgets",
  "/app/budgets/debts": "/debts",
  "/app/insights": "/insights",
  "/app/wrap": "/insights",
  "/app/settings/notifications": "/settings/reminders",
  "/app": "/home",
};

/** the notice's kind -> the screen (the last resort before Home) */
const KINDS: Record<string, PushHref> = {
  DAILY_REMINDER: "/add",
  OVERSPENDING_ALERT: "/budgets",
  WEEKLY_DIGEST: "/insights",
  MONTHLY_RECAP: "/insights",
  DEBT_DUE: "/debts",
  TEST: "/settings/reminders",
};

const text = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);

export function hrefForNotification(data: unknown, actionIdentifier?: string | null, categoryIdentifier?: string | null): PushHref {
  if (actionIdentifier === LOG_SPEND_ACTION) return "/add";
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const link = text(d.deepLink);
  if (link?.startsWith("pennyplan://")) {
    const path = link.slice("pennyplan://".length).replace(/^\/+/, "").split(/[?#]/)[0].replace(/\/+$/, "");
    const href = APP_LINKS[path];
    if (href) return href;
  }
  const url = text(d.url);
  if (url && WEB_PATHS[url]) return WEB_PATHS[url];
  const kind = text(d.kind);
  if (kind && KINDS[kind]) return KINDS[kind];
  if (categoryIdentifier === LOG_SPEND_CATEGORY) return "/add";
  return "/home";
}
