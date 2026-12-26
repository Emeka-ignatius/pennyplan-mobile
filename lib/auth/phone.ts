import { useSyncExternalStore } from "react";

import type { SyncState } from "@/components/pp/app-header";
import { claimPhone } from "@/lib/offline-sync/cycle";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { clearLocalData } from "@/lib/offline-sync/owner";
import { outboxCounts, unsyncedCount } from "@/lib/offline-sync/outbox";
import { startOfflineSync } from "@/lib/offline-sync/runtime";
import type { SyncOutcome } from "@/lib/offline-sync/sync";
import type { SyncTriggers } from "@/lib/offline-sync/triggers";

import { getUserId, markExpired } from "./session";

/**
 * What happens on the phone once a session exists, exactly as lib/offline-sync/CLAUDE.md says:
 *   claimPhone(db, userId)  ->  "ok": startOfflineSync(db, getUserId, onOutcome)
 *                           ->  "mismatch": the fallback screen with the unsent count; nothing is cleared until the
 *                               person chooses (`clearOtherPersonsWork`), and nothing is synced.
 * A `needs-signin` outcome ends the session (the outbox is kept) and "Please sign in" takes over; signing in again
 * starts the sync again (the signed-in layout calls `startPhone`).
 *
 * The sync status (for the header's sync mark) is kept here too: `usePhone()`.
 *
 * Screens call `requestSync()` after every change they save in an outbox (new entry, edit, delete, Undo, debt). The root layout
 * listens with `subscribeSyncChanges` and refreshes everything worked out from the diary (`keys.derived`) after a cycle that sent or
 * pulled something; this file stays free of React Query.
 */
export interface PhoneState {
  claim: "idle" | "claiming" | "ok" | "mismatch";
  /** whose claim `claim` describes */
  userId: string | null;
  /** "mismatch" only: changes on this phone that never reached the server (from another account) */
  otherUnsent: number;
  sync: SyncState;
  pending: number;
}

const IDLE: PhoneState = { claim: "idle", userId: null, otherUnsent: 0, sync: "saved", pending: 0 };
let state: PhoneState = IDLE;
const listeners = new Set<() => void>();
let stopSync: SyncTriggers | null = null;
let runningFor: string | null = null;
let runningDb: PennyPlanDb | null = null;
const changeListeners = new Set<() => void>();

function set(patch: Partial<PhoneState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export const getPhone = (): PhoneState => state;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const usePhone = (): PhoneState => useSyncExternalStore(subscribe, getPhone, getPhone);

export interface PhoneDeps {
  claim: typeof claimPhone;
  start: typeof startOfflineSync;
}
const REAL: PhoneDeps = { claim: claimPhone, start: startOfflineSync };

/** Did this cycle change what is on the server or on the phone (so numbers worked out from the diary are out of date)? */
const changedSomething = (outcome: SyncOutcome): boolean =>
  (outcome.state === "synced" && outcome.sent > 0) || (outcome.state === "nothing" && (outcome.pulled ?? 0) > 0);

/**
 * Called once after every cycle that sent or pulled something (never after an empty or failed one). The root layout uses it to run
 * `queryClient.invalidateQueries({ queryKey: keys.derived })`. Returns the function that stops listening.
 */
export function subscribeSyncChanges(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

async function readPending(db: PennyPlanDb): Promise<number> {
  try {
    return (await outboxCounts(db)).pending;
  } catch {
    return state.pending; // keep the last number
  }
}

async function onOutcome(db: PennyPlanDb, outcome: SyncOutcome): Promise<void> {
  if (outcome.state === "needs-signin") {
    await markExpired();
    return;
  }
  if (outcome.state === "busy") return;
  if (changedSomething(outcome)) {
    for (const listener of [...changeListeners]) {
      try {
        listener();
      } catch {
        // one listener's trouble never stops the others or the sync mark
      }
    }
  }
  const pending = await readPending(db);
  set({ pending, sync: outcome.state === "offline" ? "offline" : pending > 0 ? "waiting" : "saved" });
}

/**
 * Call right after a screen saved a change in an outbox (`createEntry`, `editEntry`, `removeEntry`, `restoreEntry`, the debt
 * functions). It moves the header's pending count at once (even with no signal), then asks the sync triggers for a cycle, the same
 * path start / reconnect / foreground use: one cycle at a time (calls made while one runs become ONE follow-up), nothing with no
 * signal or while a pause after a failed try runs, nothing after the sign-in expired. A safe no-op when signed out, before the phone
 * is claimed for this person, or on the fallback screen. Never throws; the change is already safe on the phone either way.
 */
export async function requestSync(): Promise<void> {
  const db = runningDb;
  const triggers = stopSync;
  const userId = getUserId();
  if (!db || !triggers || !userId || runningFor !== userId || state.claim !== "ok" || state.userId !== userId) return;
  const pending = await readPending(db);
  if (stopSync !== triggers || getUserId() !== userId) return; // signed out or switched while counting
  set({ pending, sync: state.sync === "offline" ? "offline" : pending > 0 ? "waiting" : state.sync });
  triggers.request();
}

/** Call once a session knows its user id (the signed-in layout does). Safe to call again: it starts only once per person. */
export async function startPhone(db: PennyPlanDb, userId: string, deps: PhoneDeps = REAL): Promise<PhoneState["claim"]> {
  if (runningFor === userId && stopSync) return "ok";
  stopPhoneSync();
  set({ claim: "claiming", userId });
  let result: "ok" | "mismatch";
  try {
    result = await deps.claim(db, userId);
  } catch {
    result = "mismatch"; // the phone's storage could not answer: the fallback screen, never a sync into the wrong diary
  }
  if (getUserId() !== userId) return "idle"; // the session changed while we waited: the new one starts its own
  if (result === "mismatch") {
    set({ claim: "mismatch", otherUnsent: await unsyncedCount(db).catch(() => 0) });
    return "mismatch";
  }
  set({ claim: "ok", otherUnsent: 0 });
  runningFor = userId;
  runningDb = db;
  stopSync = deps.start(db, getUserId, (outcome) => void onOutcome(db, outcome));
  return "ok";
}

/** Stops every sync trigger (first step of signing out; also when the session ends). Never deletes anything. */
export function stopPhoneSync(): void {
  stopSync?.();
  stopSync = null;
  runningFor = null;
  runningDb = null;
}

/**
 * The fallback's "Clear and start fresh", ONLY after the person saw the number and chose it: removes the other
 * account's unsent work for good, then starts this person's sync.
 */
export async function clearOtherPersonsWork(db: PennyPlanDb, deps: PhoneDeps = REAL): Promise<PhoneState["claim"]> {
  const userId = getUserId();
  if (!userId) return "idle";
  await clearLocalData(db, { discardUnsent: true });
  return startPhone(db, userId, deps);
}

/** Sign-out and tests: forget everything held in memory here (the diary itself is untouched). */
export function resetPhone(): void {
  stopPhoneSync();
  set(IDLE);
}
