import type { components } from "@/lib/api/schema";
import { langOf, type Lang } from "@/lib/lang";

import { phoneKv, type PhoneKv } from "./kv";

/**
 * The widget's only data: a small snapshot of the last figures a Home showed, kept in the phone's key-value store. The
 * widget draws from it alone (no network, no diary read in the background). It is removed when the person signs out, the
 * session ends, or someone else signs in (session-watch.ts). No name (not the person's, not the business's), no entries,
 * no item names: only figures, which side they are from, whose they are, and when.
 *
 * Two kinds, one key, so the latest Home wins:
 *  - personal (`v: 1`, no `side`, or `side: "personal"`): the Safe-to-Spend Card's figures, written by the personal Home.
 *  - business (`v: 2`, `side: "business"`): "Sold today" and this month's profit, written by the Business Home.
 * An app from before the business widget reads only `v: 1`, so it ignores a business snapshot (shows "Open PennyPlan"),
 * and this app still reads an old `v: 1` snapshot as personal.
 */
type SafeToSpend = components["schemas"]["SafeToSpendResponse"];

export const SNAPSHOT_KEY = "pp.widget.snapshot";
export const HIDE_KEY = "pp.widget.hideAmounts";
export const LANG_KEY = "pp.widget.lang";

export interface PersonalSnapshot {
  v: 1;
  /** absent in snapshots written before the business widget: personal */
  side?: "personal";
  /** whose figure it is (removed when someone else signs in) */
  userId: string | null;
  basis: SafeToSpend["basis"];
  period: SafeToSpend["period"];
  /** what Home shows: the server's figure less today's spends it hasn't counted yet, never below 0 */
  leftTodayKobo: number | null;
  remainingKobo: number | null;
  daysLeft: number;
  /** when the app got the figure (ms) */
  updatedAt: number;
}

export interface BusinessSnapshot {
  v: 2;
  side: "business";
  userId: string | null;
  /** Business Home's "Today · sold ₦…": today's sales, entries still waiting to send included */
  soldTodayKobo: number;
  /** Business Home's "Profit this month" (below 0 is "Under by ₦…") */
  profitMonthKobo: number;
  /** when the Business Home worked the figures out (ms) */
  updatedAt: number;
}

export type WidgetSnapshot = PersonalSnapshot | BusinessSnapshot;
export type WidgetSide = "personal" | "business";

/** Which side a kept snapshot is from (an old one without `side` is personal). */
export const sideOf = (s: WidgetSnapshot | null | undefined): WidgetSide | null => (s ? (s.v === 2 ? "business" : "personal") : null);

/** The snapshot for what Home shows now (the same sums as the Safe-to-Spend Card). */
export function snapshotFrom(safe: SafeToSpend, updatedAt: number, notCountedKobo: number, userId: string | null): PersonalSnapshot {
  const less = (kobo: number | null) => (kobo === null ? null : Math.max(0, kobo - Math.max(0, notCountedKobo)));
  return { v: 1, userId, basis: safe.basis, period: safe.period, leftTodayKobo: less(safe.leftTodayKobo), remainingKobo: less(safe.remainingInPeriodKobo), daysLeft: safe.daysLeft, updatedAt };
}

/** The snapshot for what the Business Home shows now: its own figures, nothing else (never the business's name). */
export function businessSnapshotFrom({ soldTodayKobo, profitMonthKobo }: { soldTodayKobo: number; profitMonthKobo: number }, updatedAt: number, userId: string | null): BusinessSnapshot {
  return { v: 2, side: "business", userId, soldTodayKobo: Math.max(0, Math.round(soldTodayKobo)), profitMonthKobo: Math.round(profitMonthKobo), updatedAt };
}

const isPersonal = (s: PersonalSnapshot): boolean =>
  s.v === 1 && (s.side === undefined || s.side === "personal") && typeof s.updatedAt === "number" && typeof s.daysLeft === "number" && (s.period === "WEEK" || s.period === "MONTH");
const isBusiness = (s: BusinessSnapshot): boolean =>
  s.v === 2 && s.side === "business" && typeof s.updatedAt === "number" && Number.isFinite(s.soldTodayKobo) && Number.isFinite(s.profitMonthKobo);
const isSnapshot = (x: unknown): x is WidgetSnapshot => {
  if (!x || typeof x !== "object") return false;
  const s = x as WidgetSnapshot;
  return s.v === 2 ? isBusiness(s) : isPersonal(s as PersonalSnapshot);
};

export function readSnapshot(kv: PhoneKv = phoneKv): WidgetSnapshot | null {
  try {
    const raw = kv.get(SNAPSHOT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Keeps the snapshot; true when it changed (so the widget is redrawn only when there is something new). */
export function writeSnapshot(snapshot: WidgetSnapshot, kv: PhoneKv = phoneKv): boolean {
  const next = JSON.stringify(snapshot);
  if (kv.get(SNAPSHOT_KEY) === next) return false;
  return kv.set(SNAPSHOT_KEY, next);
}

export function clearSnapshot(kv: PhoneKv = phoneKv): boolean {
  if (kv.get(SNAPSHOT_KEY) === null) return false;
  kv.remove(SNAPSHOT_KEY);
  return true;
}

/** Settings › "Hide amounts on the widget". Off unless the person turned it on. */
export const readHideAmounts = (kv: PhoneKv = phoneKv): boolean => kv.get(HIDE_KEY) === "1";
export const writeHideAmounts = (hide: boolean, kv: PhoneKv = phoneKv): boolean => kv.set(HIDE_KEY, hide ? "1" : "0");

/** The last language the app knew: a widget can't change language while it sits on the home screen. */
export const readWidgetLang = (kv: PhoneKv = phoneKv): Lang => langOf(kv.get(LANG_KEY));
export function writeWidgetLang(lang: Lang, kv: PhoneKv = phoneKv): boolean {
  if (readWidgetLang(kv) === lang && kv.get(LANG_KEY) !== null) return false;
  return kv.set(LANG_KEY, lang);
}

/** Everything a widget is drawn from, read once per draw. */
export interface WidgetInput {
  snapshot: WidgetSnapshot | null;
  hide: boolean;
  lang: Lang;
  now: number;
}

export const readWidgetInput = (kv: PhoneKv = phoneKv, now: number = Date.now()): WidgetInput => ({ snapshot: readSnapshot(kv), hide: readHideAmounts(kv), lang: readWidgetLang(kv), now });
