import { useEffect } from "react";

import { getUserId } from "@/lib/auth/session";
import type { components } from "@/lib/api/schema";
import type { Lang } from "@/lib/messages/messages";

import { phoneKv, type PhoneKv } from "./kv";
import { watchWidgetSession } from "./session-watch";
import { snapshotFrom, writeSnapshot, writeWidgetLang } from "./snapshot";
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
}

/**
 * Home's one line for the widget: keeps the snapshot in step with the figure Home shows, and the widget's language with
 * the app's, then redraws the widgets when either changed. Nothing is written without a figure from the API.
 */
export function useWidgetSnapshot({ safe, updatedAt, notCountedKobo, lang }: WidgetSnapshotInput, deps: { kv?: PhoneKv; refresh?: () => Promise<void>; userId?: () => string | null } = {}): void {
  const kv = deps.kv ?? phoneKv;
  const refresh = deps.refresh ?? (() => refreshWidgets(kv));
  const userId = deps.userId ?? getUserId;
  useEffect(() => {
    if (!deps.kv) watchWidgetSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      let changed = writeWidgetLang(lang, kv);
      if (safe && updatedAt > 0) changed = writeSnapshot(snapshotFrom(safe, updatedAt, notCountedKobo, userId()), kv) || changed;
      if (changed) void refresh().catch(() => undefined);
    } catch {
      // a widget must never break Home
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the figure, its time and the language are what matter
  }, [safe, updatedAt, notCountedKobo, lang]);
}
