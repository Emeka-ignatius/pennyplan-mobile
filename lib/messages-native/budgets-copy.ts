import type { Lang } from "@/lib/messages/messages";

/**
 * Words the Budgets screen (P4-Budgets, -BudgetNew, -BudgetsEmpty) needs that `lib/messages` doesn't have yet. Every line
 * that exists there (the budget lines in `copy.ts`, the debt lines in `debts-copy.ts`) is used from there.
 * Mobile-only for now: each line is to move to the web's `lib/messages` and come back through `pnpm shared:pull`.
 * Same rules as `lib/messages`: plain, kind, no jargon, no blame (budgets-copy.test.ts).
 * Pidgin lines are a first pass and need a native speaker's review before launch.
 */
export interface BudgetsCopy {
  /** under the bar on the navy card: "₦16,400 of ₦26,000 · all your spending" */
  heroSpentLine: (spent: string, limit: string) => string;
  /** read out for the navy card, which opens the limit to change */
  heroAria: (period: string, amount: string) => string;
  /** the sheet's main button (artboard words) */
  saveBudget: string;
  /** the "My debts" row when debts are open: "₦45,000 left to pay · 2 people" */
  debtsRowOpen: (left: string, people: string) => string;
  /** read out for a category row */
  rowAria: (name: string, left: string, spentOfLimit: string, status: string) => string;
}

const EN: BudgetsCopy = {
  heroSpentLine: (spent, limit) => `${spent} of ${limit} · all your spending`,
  heroAria: (period, amount) => `All your spending ${period}. Safe to spend today ${amount}. Change the limit`,
  saveBudget: "Save budget",
  debtsRowOpen: (left, people) => `${left} left to pay · ${people}`,
  rowAria: (name, left, spentOfLimit, status) => `${name}: ${left}, ${spentOfLimit}. ${status}. Change it`,
};

const PCM: BudgetsCopy = {
  heroSpentLine: (spent, limit) => `${spent} out of ${limit} · all wetin you spend`,
  heroAria: (period, amount) => `All wetin you spend ${period}. Wetin you fit spend today na ${amount}. Change di limit`,
  saveBudget: "Save budget",
  debtsRowOpen: (left, people) => `${left} remain to pay · ${people}`,
  rowAria: (name, left, spentOfLimit, status) => `${name}: ${left}, ${spentOfLimit}. ${status}. Change am`,
};

export const budgetsCopyEnglish: BudgetsCopy = EN;
export const budgetsCopy = (lang: Lang): BudgetsCopy => (lang === "PCM" ? PCM : EN);
