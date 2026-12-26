import type { PennyPlanDb, ServerDebt } from "./db";
import { mergeServerDebts, snapshotSynced } from "./debts-server";
import { exclusive, shareSync } from "./lock";
import { unsyncedCount } from "./outbox";
import { bindOwner, switchOwner } from "./owner";
import { pullChanges, type FetchChanges } from "./pull";
import { saveBusiness, type SavedBusiness } from "./saved-business";
import { runOutbox, sessionCheck, type SendDebtsFn, type SendFn, type SyncOptions, type SyncOutcome } from "./sync";

/** How the cycle reaches the server. In the app these are `api.ts` here; tests plug in fakes. */
export interface SyncDeps {
  sendEntries: SendFn;
  sendDebts: SendDebtsFn;
  fetchChanges: FetchChanges;
  fetchDebts: () => Promise<ServerDebt[]>;
}

/**
 * One full sync, as the web's `useDiary().runSync` does it, inside the one lock (a second call while it runs shares it):
 *  1. send the queue: debts first, then entries;
 *  2. only when nothing of ours was waiting (opening the app, reconnecting), catch up with what changed elsewhere: entries through
 *     `GET /v1/entries/changes`, then debts through `GET /v1/debts`, merged so unsent and newer local work always wins.
 * Nothing is sent or pulled unless the diary belongs to the person signed in now (`userId`, read again before each call).
 * A failed catch-up is quiet: what was merged stays, and it resumes next time. When the catch-up changed anything on the phone the
 * outcome says how much (`{ state: "nothing", pulled }`), so the app knows to refresh what it worked out from the diary.
 */
export function runSyncCycle(db: PennyPlanDb, userId: NonNullable<SyncOptions["userId"]>, deps: SyncDeps): Promise<SyncOutcome> {
  return shareSync(db, async () => {
    const result = await runOutbox(db, deps.sendEntries, deps.sendDebts, { userId });
    if (result.state !== "nothing") return result;

    const before = await snapshotSynced(db); // what was already safely sent before we ask, so a debt sent meanwhile is never mistaken for a deleted one
    const guarded: FetchChanges = async (query) => {
      if (await sessionCheck(db, userId)) throw new Error("The session changed; the catch-up stops.");
      return deps.fetchChanges(query);
    };
    let pulled = 0;
    try {
      pulled += await pullChanges(db, guarded);
    } catch {
      // no signal, or signed out part way: what was merged stays, and the next pull resumes (pages merged before the drop are not
      // counted here; the next cycle that brings anything refreshes the numbers)
    }
    try {
      if (!(await sessionCheck(db, userId))) pulled += await mergeServerDebts(db, await deps.fetchDebts(), before);
    } catch {
      // same: a new phone fills its debts the next time it can reach the server
    }
    return pulled > 0 ? { state: "nothing", pulled } : result;
  });
}

/**
 * Call right after someone signs in, BEFORE any sync for them. Binds the phone to them; if the diary belongs to someone else, sets that
 * person's unsent work aside and hands back this person's own (`switchOwner`). "mismatch" only if the switch itself failed (a storage
 * problem): then show the fallback screen (`unsyncedCount` gives the number; `clearLocalData(db, { discardUnsent: true })` only after
 * the person chose it), and do not sync.
 */
export async function claimPhone(db: PennyPlanDb, userId: string): Promise<"ok" | "mismatch"> {
  const bound = await bindOwner(db, userId);
  if (bound === "ok") return "ok";
  try {
    return await switchOwner(db, userId);
  } catch {
    return "mismatch";
  }
}

/**
 * Call when the person taps "Sign out", BEFORE the sign-in token is removed. Waits for a running sync to finish, so nothing is sent
 * half with one session and half with none, and says how many changes have not reached the server. Signing out NEVER deletes them:
 * they stay on this phone and send when this person signs in again (or are parked if someone else signs in). The screen confirms
 * with that number when it is above 0 (spec 13.2).
 */
export async function prepareSignOut(db: PennyPlanDb): Promise<{ unsent: number }> {
  return exclusive(db, async () => ({ unsent: await unsyncedCount(db) }));
}

/** Remembers the server's answer about the person's business for offline use (call it where `GET /v1/business` is answered). */
export async function rememberBusiness(db: PennyPlanDb, userId: string, fetchBusiness: () => Promise<SavedBusiness | null>): Promise<SavedBusiness | null> {
  const business = await fetchBusiness();
  await saveBusiness(db, userId, business);
  return business;
}
