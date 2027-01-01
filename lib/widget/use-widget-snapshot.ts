import { useEffect } from "react";

import { getUserId } from "@/lib/auth/session";
import type { components } from "@/lib/api/schema";
import type { Lang } from "@/lib/lang/messages";

import { phoneKv, type PhoneKv } from "./kv";
import { watchWidgetSession } from "./session-watch";
import { businessSnapshotFrom, snapshotFrom, writeSnapshot, writeWidgetLang, type WidgetSnapshot } from "./snapshot";
import { refreshWidgets } from "./update";

type SafeToSpend = components["schemas"]["SafeToSpendResponse"];

export interface WidgetSnapshotInput {
  /** Home's safe-to-spend answer (useSafeToSpend().data) */
  safe: SafeToSpend | undefined;
  /** when it was fetched (useSafeToSpend().dataUpdatedAt) */
  updatedAt: number;
  /** today's spends on the phone the server hasn't counted yet (Home's `notCounted`) */
  notCountedKobo: number;
  lang: Lang;
  /**
   * Home is the screen in front (useScreenFocused). Someone with both sides has both Homes mounted; only the one in front
   * writes, so the widget shows the side whose Home was opened last. Default true.
   */
  active?: boolean;
}

type Deps = { kv?: PhoneKv; refresh?: () => Promise<void>; userId?: () => string | null };

/** Writes the language and (when there is one) the snapshot, then redraws when either changed. Never throws. */
function useKeepSnapshot(make: ((userId: string | null) => WidgetSnapshot) | null, lang: Lang, active: boolean, deps: Deps, key: readonly unknown[]): void {
  const kv = deps.kv ?? phoneKv;
  const refresh = deps.refresh ?? (() => refreshWidgets(kv));
  const userId = deps.userId ?? getUserId;
  useEffect(() => {
    if (!deps.kv) watchWidgetSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!active) return;
    try {
      let changed = writeWidgetLang(lang, kv);
      if (make) changed = writeSnapshot(make(userId()), kv) || changed;
      if (changed) void refresh().catch(() => undefined);
    } catch {
      // a widget must never break Home
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the figures, their time, the language and being in front are what matter
  }, [...key, lang, active]);
}

/**
 * Home's one line for the widget: keeps the snapshot in step with the figure Home shows, and the widget's language with
 * the app's, then redraws the widgets when either changed. Nothing is written without a figure from the API.
 */
export function useWidgetSnapshot({ safe, updatedAt, notCountedKobo, lang, active = true }: WidgetSnapshotInput, deps: Deps = {}): void {
  const make = safe && updatedAt > 0 ? (userId: string | null) => snapshotFrom(safe, updatedAt, notCountedKobo, userId) : null;
  useKeepSnapshot(make, lang, active, deps, [safe, updatedAt, notCountedKobo]);
}

export interface BusinessWidgetInput {
  /** Business Home's own figures (null while it has none: loading, paused, no business) */
  figures: { soldTodayKobo: number; profitMonthKobo: number } | null;
  /** when the business entries were read (useBusinessEntries().dataUpdatedAt) */
  updatedAt: number;
  lang: Lang;
  /** the Business Home is the screen in front */
  active?: boolean;
}

/**
 * The Business Home's one line for the widget: the same as `useWidgetSnapshot`, with the business figures ("Sold today",
 * "Profit this month"). Never the business's name, an entry or an item.
 */
export function useBusinessWidgetSnapshot({ figures, updatedAt, lang, active = true }: BusinessWidgetInput, deps: Deps = {}): void {
  const sold = figures?.soldTodayKobo ?? null;
  const profit = figures?.profitMonthKobo ?? null;
  const make = sold !== null && profit !== null && updatedAt > 0 ? (userId: string | null) => businessSnapshotFrom({ soldTodayKobo: sold, profitMonthKobo: profit }, updatedAt, userId) : null;
  useKeepSnapshot(make, lang, active, deps, [sold, profit, updatedAt]);
}
