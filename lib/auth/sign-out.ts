import type { QueryClient } from "@tanstack/react-query";

import { prepareSignOut } from "@/lib/offline-sync/cycle";
import type { PennyPlanDb } from "@/lib/offline-sync/db";

import { endServerSession } from "./auth-api";
import { forgetGoogleAccount } from "./google";
import { resetPhone, startPhone, stopPhoneSync } from "./phone";
import { clearSession, getToken, getUserId } from "./session";

/**
 * Hook for M9 (push): unregister this phone's push token while the session still works. The push agent sets it once
 * at start with `setPushUnregister(fn)`; sign-out calls it with the token still valid, and never lets it block or fail
 * signing out.
 *
 * Push (M9, built): `lib/push` `startPush` calls `setPushUnregister(unregisterForSignOut)` (DELETE /v1/push/devices with the session).
 */
let unregisterPush: (() => Promise<void>) | null = null;
export function setPushUnregister(fn: (() => Promise<void>) | null): void {
  unregisterPush = fn;
}

export type SignOutResult = "signed-out" | "kept";

export interface SignOutOptions {
  db: PennyPlanDb;
  /**
   * Asked ONLY when changes have not reached the server: show the number, say they stay on this phone, and answer
   * true to sign out or false to stay. (Signing out never deletes them; they send when this person signs in again.)
   */
  confirmUnsent: (unsent: number) => Promise<boolean>;
  queryClient?: QueryClient;
  /** tests: the doors, replaced */
  deps?: Partial<SignOutDeps>;
}

export interface SignOutDeps {
  stopSync: () => void;
  prepare: typeof prepareSignOut;
  unregisterPush: () => Promise<void>;
  endServerSession: typeof endServerSession;
  forgetGoogle: () => Promise<void>;
  deleteToken: () => Promise<void>;
  restartSync: () => void;
}

/**
 * "Sign out", for the Settings screen (and the "someone else used this phone" fallback). The order matters:
 *   1. stop the sync triggers, so nothing goes out half with one session and half with none
 *   2. prepareSignOut(db): wait for a running sync, count what has not reached the server
 *   3. unsent > 0: confirm with the number (the work stays on this phone); "stay" starts the sync again
 *   4. M9's hook: unregister the push token (while the session still works)
 *   5. POST /v1/auth/sign-out with the token (offline is fine: the token is deleted here anyway)
 *   6. delete the token from secure storage, LAST
 * Never calls `clearLocalData`: the diary and its outbox stay on the phone for this person (or are parked if someone
 * else signs in).
 */
export async function signOut({ db, confirmUnsent, queryClient, deps = {} }: SignOutOptions): Promise<SignOutResult> {
  const d: SignOutDeps = {
    stopSync: stopPhoneSync,
    prepare: prepareSignOut,
    unregisterPush: async () => {
      await unregisterPush?.();
    },
    endServerSession,
    forgetGoogle: forgetGoogleAccount,
    deleteToken: clearSession,
    restartSync: () => {
      const userId = getUserId();
      if (userId) void startPhone(db, userId);
    },
    ...deps,
  };

  d.stopSync();
  const { unsent } = await d.prepare(db);
  if (unsent > 0 && !(await confirmUnsent(unsent))) {
    d.restartSync();
    return "kept";
  }
  try {
    await d.unregisterPush();
  } catch {
    // never block signing out on the push service
  }
  const token = getToken();
  if (token) await d.endServerSession(token);
  await d.forgetGoogle();
  queryClient?.clear();
  resetPhone();
  await d.deleteToken();
  return "signed-out";
}
