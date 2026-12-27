import { isDay } from "@/components/ui/date-time";
import { summarise } from "@/lib/debts/debt-math";
import type { DebtsCopy } from "@/lib/messages/debts-copy";
import type { DebtsNativeCopy } from "@/lib/messages-native/debts-copy";
import { localDay, sortOpenDebts, type DebtView } from "@/lib/offline-sync/debts";

/**
 * What the debt screens show, worked out from the phone's own debts. Pure, so every case is tested (debt-view.test.ts). The same
 * rules as the web's app/app/budgets/debts/_lib/debt-view.ts; dates are written with the copy's month names (no `Intl` needed).
 */

const DAY_MS = 86_400_000;
type DateWords = Pick<DebtsNativeCopy, "shortDate" | "months">;

/** "5 Dec" for a plain day "2026-12-05". */
export const shortDay = (day: string, words: DateWords): string => {
  const [, m, d] = day.split("-").map(Number);
  return words.shortDate(d ?? 1, words.months[(m ?? 1) - 1] ?? "");
};

/** "5 Dec" for a moment, in the phone's own time. */
export const shortMoment = (at: Date | string, words: DateWords): string => {
  const d = typeof at === "string" ? new Date(at) : at;
  return words.shortDate(d.getDate(), words.months[d.getMonth()] ?? "");
};

/** Whole days from today to a due day (negative once it has passed), counted on the calendar, not by clock hours. */
export function daysUntil(dueOn: string, now: Date = new Date()): number {
  const [y, m, d] = dueOn.split("-").map(Number);
  const due = Date.UTC(y, (m ?? 1) - 1, d ?? 1);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((due - today) / DAY_MS);
}

/** When it is due, said kindly: "Due today", "Due in 5 days", the date for far-off days, "Was due 3 Nov" once passed (never "overdue"). */
export function dueLabel(dueOn: string | null, copy: Pick<DebtsCopy, "dueToday" | "dueTomorrow" | "dueIn" | "dueOn" | "duePast">, words: DateWords, now: Date = new Date()): string | null {
  if (!dueOn) return null;
  const days = daysUntil(dueOn, now);
  if (days < 0) return copy.duePast(shortDay(dueOn, words));
  if (days === 0) return copy.dueToday;
  if (days === 1) return copy.dueTomorrow;
  if (days <= 30) return copy.dueIn(days);
  return copy.dueOn(shortDay(dueOn, words));
}

/** How far through the debt the person is, 0 to 100, rounded down so "100% paid" is only ever true. */
export const paidPercent = (paidKobo: number, totalKobo: number): number => (totalKobo <= 0 ? 0 : Math.max(0, Math.min(100, Math.floor((paidKobo / totalKobo) * 100))));

export interface GroupedDebts {
  open: DebtView[];
  cleared: DebtView[];
  forgiven: DebtView[];
}

/** Open ones the way the spec lists them (earliest due date, then the smallest left); cleared newest first; forgiven by name. */
export function groupDebts(views: readonly DebtView[]): GroupedDebts {
  const by = (status: string) => views.filter((v) => v.figures.status === status);
  return {
    open: sortOpenDebts(by("OPEN")),
    cleared: by("CLEARED").sort((a, b) => (b.figures.clearedAt?.getTime() ?? 0) - (a.figures.clearedAt?.getTime() ?? 0)),
    forgiven: by("FORGIVEN").sort((a, b) => a.debt.personName.localeCompare(b.debt.personName)),
  };
}

export interface PageSummary {
  owedKobo: number;
  paidKobo: number;
  remainingKobo: number;
  openCount: number;
}

export function pageSummary(views: readonly DebtView[]): PageSummary {
  const s = summarise(views.map((v) => v.figures));
  return { owedKobo: s.owedKobo, paidKobo: s.paidKobo, remainingKobo: s.remainingKobo, openCount: s.openCount };
}

const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/** An open debt with the same name (ignoring case and spacing): the sheet offers "Add to it" instead of a second one. */
export const findOpenSameName = (views: readonly DebtView[], name: string): DebtView | null => {
  const key = nameKey(name);
  return key ? (views.find((v) => v.figures.status === "OPEN" && nameKey(v.debt.personName) === key) ?? null) : null;
};

/** Debts that are cleared and whose "cleared" moment was never shown (here or on another phone). */
export const needingMoment = (views: readonly DebtView[]): DebtView[] => views.filter((v) => v.figures.status === "CLEARED" && !v.debt.celebratedAt);

/** Anything still waiting to be sent: the debt itself or one of its "borrowed more" rows. Repayments carry their own mark. */
export const isWaiting = (v: DebtView): boolean => !v.debt.synced || v.increases.some((i) => !i.synced);

// ------------------------------------------------------------------------------ due date presets (no date picker yet)

export type DueChoice = "none" | "week" | "twoWeeks" | "month" | "threeMonths";
export const DUE_CHOICES: readonly DueChoice[] = ["none", "week", "twoWeeks", "month", "threeMonths"];

/** The plain day a preset means, counted from today on the calendar. */
export function dueFromChoice(choice: DueChoice, now: Date = new Date()): string | null {
  if (choice === "none") return null;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (choice === "week") d.setDate(d.getDate() + 7);
  else if (choice === "twoWeeks") d.setDate(d.getDate() + 14);
  else d.setMonth(d.getMonth() + (choice === "month" ? 1 : 3));
  return localDay(d);
}

/**
 * The day a due-date choice saves: a preset counted from today, a day picked in the date dialog ("2026-01-15") as it is, or
 * the day already saved ("keep").
 */
export function dueOnFor(value: DueChoice | "keep" | string, kept: string | null, now: Date = new Date()): string | null {
  if (value === "keep") return kept;
  if ((DUE_CHOICES as readonly string[]).includes(value)) return dueFromChoice(value as DueChoice, now);
  return isDay(value) ? value : null;
}

export const dueChoiceLabel = (choice: DueChoice, d: Pick<DebtsCopy, "clearDate">, n: Pick<DebtsNativeCopy, "dueWeek" | "dueTwoWeeks" | "dueMonth" | "dueThreeMonths">): string =>
  ({ none: d.clearDate, week: n.dueWeek, twoWeeks: n.dueTwoWeeks, month: n.dueMonth, threeMonths: n.dueThreeMonths })[choice];

/** One payment's place in the history. */
export interface HistoryRow {
  key: string;
  kind: "paid" | "more";
  id: string;
  amountKobo: number;
  at: number;
  date: string;
  channelId: string | null;
  synced: boolean;
}

/** Payments and "borrowed more" rows, newest first. */
export function historyRows(view: DebtView, payments: readonly { id: string; amountKobo: number; occurredAt: string; accountId: string | null; synced: boolean }[], words: DateWords): HistoryRow[] {
  const rows: HistoryRow[] = [
    ...payments.map((e) => ({ key: `p-${e.id}`, kind: "paid" as const, id: e.id, amountKobo: e.amountKobo, at: Date.parse(e.occurredAt), date: shortMoment(e.occurredAt, words), channelId: e.accountId, synced: e.synced })),
    ...view.increases.map((i) => ({ key: `m-${i.id}`, kind: "more" as const, id: i.id, amountKobo: i.amountKobo, at: Date.parse(`${i.addedOn}T12:00:00`), date: shortDay(i.addedOn, words), channelId: null, synced: i.synced })),
  ];
  return rows.sort((a, b) => b.at - a.at);
}
