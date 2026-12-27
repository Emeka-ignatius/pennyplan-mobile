import { getSession, subscribeSession, type SessionState } from "@/lib/auth/session";

import { phoneKv, type PhoneKv } from "./kv";
import { clearSnapshot, readSnapshot } from "./snapshot";
import { refreshWidgets } from "./update";

/**
 * Takes the figure off the widget when it stops being this person's: signed out, the session ended, or someone else
 * signed in. Uses lib/auth's public `subscribeSession` only (no change to lib/auth). Started once per app run, as the
 * app starts (app/+native-intent.tsx is loaded with the router), and again by Home (harmless); the first check covers a
 * run that starts already signed out.
 */
export interface SessionWatchDeps {
  getSession: () => SessionState;
  subscribe: (listener: () => void) => () => void;
  kv: PhoneKv;
  refresh: () => Promise<void>;
}

const REAL: SessionWatchDeps = { getSession, subscribe: subscribeSession, kv: phoneKv, refresh: () => refreshWidgets() };

let stop: (() => void) | null = null;

/** true when the kept figure must go, for the session as it is now (pure). */
export function figureMustGo(session: SessionState, snapshotUserId: string | null): boolean {
  switch (session.status) {
    case "loading":
      return false;
    case "signed-out":
    case "expired":
      return true;
    case "signed-in":
      return session.userId !== null && session.userId !== snapshotUserId; // still finishing sign-in: wait
  }
}

export function watchWidgetSession(deps: SessionWatchDeps = REAL): void {
  if (stop) return;
  const check = () => {
    try {
      const snapshot = readSnapshot(deps.kv);
      if (!snapshot || !figureMustGo(deps.getSession(), snapshot.userId)) return;
      if (clearSnapshot(deps.kv)) void deps.refresh().catch(() => undefined);
    } catch {
      // a widget must never break sign-out
    }
  };
  stop = deps.subscribe(check);
  check();
}

export function resetWidgetSessionWatchForTests(): void {
  stop?.();
  stop = null;
}
