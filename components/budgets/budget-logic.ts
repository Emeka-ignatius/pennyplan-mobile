import type { HomeCopy } from "@/lib/messages/copy";
import { formatNaira } from "@/lib/money";
import type { Budget, BudgetPeriod } from "@/lib/queries/budgets";

/**
 * What the Budgets screen shows, worked out from GET /v1/budgets. Pure, so each case is tested (budget-logic.test.ts). The same
 * rules as the web's app/app/budgets/_lib/budgets.ts.
 */

export interface BudgetGroups {
  /** the limit on all spending for the period, if set */
  overall: Budget | null;
  /** limits on one category, the most used first so what needs a look is on top */
  categories: Budget[];
}

export function groupBudgets(list: readonly Budget[], period: BudgetPeriod): BudgetGroups {
  const own = list.filter((b) => b.period === period);
  return {
    overall: own.find((b) => b.categoryId === null) ?? null,
    categories: own.filter((b) => b.categoryId !== null).sort((a, b) => b.percentUsed - a.percentUsed || (a.categoryName ?? "").localeCompare(b.categoryName ?? "")),
  };
}

/** Open on the week, unless the person only has monthly limits (as on the web). */
export const defaultPeriod = (list: readonly Budget[]): BudgetPeriod => (list.length > 0 && !list.some((b) => b.period === "WEEK") ? "MONTH" : "WEEK");

/** Both periods have a budget: only then is the Week · Month switch worth showing. */
export const hasBothPeriods = (list: readonly Budget[]): boolean => list.some((b) => b.period === "WEEK") && list.some((b) => b.period === "MONTH");

/** How full the BAR is, 0 to 100, whatever the API sends. The words use the real figure. */
export const fillPercent = (b: Pick<Budget, "percentUsed">): number => Math.max(0, Math.min(100, Math.round(b.percentUsed)));

/** Orange while there is room, amber from "nearly used up" (DESIGN.md: never red for spending). */
export const barTone = (status: Budget["status"]): "brand" | "warning" => (status === "on_track" ? "brand" : "warning");

/** Down to whole naira, so a daily figure never shows kobo and never says a little more than there is. */
export const wholeNaira = (kobo: number): number => Math.floor(kobo / 100) * 100;

/** What is left to spend each remaining day, in whole naira: the "safe to spend today" figure. Null once money or days run out. */
export const perDayKobo = (b: Pick<Budget, "remainingKobo" | "daysLeft">): number | null => (b.remainingKobo > 0 && b.daysLeft > 0 ? wholeNaira(b.remainingKobo / b.daysLeft) : null);

/** One kind line for a budget: pacing well, nearly used up, or over by. */
export function statusLine(b: Pick<Budget, "status" | "remainingKobo">, copy: Pick<HomeCopy, "budgetOverBy" | "budgetNear" | "budgetPacingWell">): string {
  if (b.status === "over") return copy.budgetOverBy(formatNaira(Math.max(0, -b.remainingKobo)));
  return b.status === "near" ? copy.budgetNear : copy.budgetPacingWell;
}

/** What the category limits add up to for a period, leaving out one budget being changed and adding the amount being typed. */
export function plannedInCategories(list: readonly Budget[], period: BudgetPeriod, { excludeId, adding = 0 }: { excludeId?: string; adding?: number } = {}): number {
  return list.filter((b) => b.period === period && b.categoryId !== null && b.id !== excludeId).reduce((sum, b) => sum + b.amountKobo, 0) + adding;
}

/** The budget already set for this category (or all spending, null) in this period. The API refuses a second one. */
export const existing = (list: readonly Budget[], categoryId: string | null, period: BudgetPeriod): Budget | undefined => list.find((b) => b.categoryId === categoryId && b.period === period);

/** Days in the week (7) or in this calendar month, for "about ₦X a day". */
export const daysInPeriod = (period: BudgetPeriod, now: Date = new Date()): number => (period === "WEEK" ? 7 : new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate());
