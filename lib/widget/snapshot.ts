import type { components } from "@/lib/api/schema";
import type { Lang } from "@/lib/messages/messages";

import { phoneKv, type PhoneKv } from "./kv";

/**
 * The widget's only data: a small snapshot of the last safe-to-spend figure Home showed, kept in the phone's key-value
 * store. The widget draws from it alone (no network, no diary read in the background). Home writes it when it has a
 * fresh figure; it is removed when the person signs out, the session ends, or someone else signs in (session-watch.ts).
 * No name, no entries: only the figures the Safe-to-Spend Card shows, and when.
 */
type SafeToSpend = components["schemas"]["SafeToSpendResponse"];

export const SNAPSHOT_KEY = "pp.widget.snapshot";
export const HIDE_KEY = "pp.widget.hideAmounts";
export const LANG_KEY = "pp.widget.lang";

export interface WidgetSnapshot {
  v: 1;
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

/** The snapshot for what Home shows now (the same sums as the Safe-to-Spend Card). */
export function snapshotFrom(safe: SafeToSpend, updatedAt: number, notCountedKobo: number, userId: string | null): WidgetSnapshot {
  const less = (kobo: number | null) => (kobo === null ? null : Math.max(0, kobo - Math.max(0, notCountedKobo)));
  return { v: 1, userId, basis: safe.basis, period: safe.period, leftTodayKobo: less(safe.leftTodayKobo), remainingKobo: less(safe.remainingInPeriodKobo), daysLeft: safe.daysLeft, updatedAt };
}

const isSnapshot = (x: unknown): x is WidgetSnapshot => {
  const s = x as WidgetSnapshot | null;
  return !!s && s.v === 1 && typeof s.updatedAt === "number" && typeof s.daysLeft === "number" && (s.period === "WEEK" || s.period === "MONTH");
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
export const readWidgetLang = (kv: PhoneKv = phoneKv): Lang => (kv.get(LANG_KEY) === "PCM" ? "PCM" : "EN");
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
