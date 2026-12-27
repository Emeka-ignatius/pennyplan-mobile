import type { QueryClient } from "@tanstack/react-query";

import { startPhone, stopPhoneSync } from "@/lib/auth/phone";
import { getUserId } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/sign-out";
import { prepareSignOut } from "@/lib/offline-sync/cycle";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { clearLocalData } from "@/lib/offline-sync/owner";
import { forgetPushLocally } from "@/lib/push/push";
import { deleteMyAccount } from "@/lib/queries/account";

/** The doors `deleteAccount` uses, replaceable in tests. */
export interface DeleteAccountDeps {
  stopSync: () => void;
  /** waits for a sync that is already running (so nothing is half-sent when the account goes) */
  waitForSync: (db: PennyPlanDb) => Promise<unknown>;
  restartSync: (db: PennyPlanDb) => void;
  deleteOnServer: () => Promise<unknown>;
  clearPhone: (db: PennyPlanDb) => Promise<void>;
  signOut: typeof signOut;
}

const REAL: DeleteAccountDeps = {
  stopSync: stopPhoneSync,
  waitForSync: prepareSignOut,
  restartSync: (db) => {
    const userId = getUserId();
    if (userId) void startPhone(db, userId);
  },
  deleteOnServer: deleteMyAccount,
  // The account was deleted: this is the one case lib/offline-sync allows clearing unsent work without the server
  // (its CLAUDE.md, "clearLocalData ... or the account was deleted"). The person saw the unsent number in the dialog.
  clearPhone: (db) => clearLocalData(db, { discardUnsent: true }),
  signOut,
};

/**
 * "Delete everything" (P5-DeleteAccount), mirroring the web's privacy screen: delete on the server, then clear this
 * phone, then sign out. In order:
 *   1. stop the sync triggers and wait for a running sync, so no entry goes out half-way through
 *   2. DELETE /v1/me with the exact phrase. If it does not go through (no signal, a problem), nothing is cleared, the
 *      sync starts again, and the error is thrown for the screen to show in plain words.
 *   3. clear the diary and both outboxes on this phone (unsent work included: the account it belonged to is gone)
 *   4. sign out with lib/auth's own `signOut` (its order unchanged; nothing is unsent any more, so it never asks).
 *      The gate then moves to sign-in by itself. Its push step only forgets the phone's push record here
 *      (`forgetPushLocally`): the API removed this phone's push rows with the account, and a call now would be refused.
 * If step 3 fails (the phone's storage), signing out still happens: the account is already gone, and the next person
 * to sign in on this phone meets the "someone else used this phone" choice instead.
 */
export async function deleteAccount({ db, queryClient, deps = {} }: { db: PennyPlanDb; queryClient?: QueryClient; deps?: Partial<DeleteAccountDeps> }): Promise<"deleted"> {
  const d: DeleteAccountDeps = { ...REAL, ...deps };
  d.stopSync();
  try {
    await d.waitForSync(db);
    await d.deleteOnServer();
  } catch (error) {
    d.restartSync(db);
    throw error;
  }
  try {
    await d.clearPhone(db);
  } catch {
    // the account is gone either way; see the note above
  }
  await d.signOut({ db, confirmUnsent: async () => true, queryClient, deps: { unregisterPush: forgetPushLocally } });
  return "deleted";
}
