import { useSyncExternalStore } from "react";

import type { SyncState } from "@/components/pp/app-header";
import { claimPhone } from "@/lib/offline-sync/cycle";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { clearLocalData } from "@/lib/offline-sync/owner";
import { outboxCounts, unsyncedCount } from "@/lib/offline-sync/outbox";
import { startOfflineSync } from "@/lib/offline-sync/runtime";
import type { SyncOutcome } from "@/lib/offline-sync/sync";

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
let stopSync: (() => void) | null = null;
let runningFor: string | null = null;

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

async function onOutcome(db: PennyPlanDb, outcome: SyncOutcome): Promise<void> {
  if (outcome.state === "needs-signin") {
    await markExpired();
    return;
  }
  if (outcome.state === "busy") return;
  let pending = state.pending;
  try {
    pending = (await outboxCounts(db)).pending;
  } catch {
    // keep the last number
  }
  set({ pending, sync: outcome.state === "offline" ? "offline" : pending > 0 ? "waiting" : "saved" });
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
  stopSync = deps.start(db, getUserId, (outcome) => void onOutcome(db, outcome));
  return "ok";
}

/** Stops every sync trigger (first step of signing out; also when the session ends). Never deletes anything. */
export function stopPhoneSync(): void {
  stopSync?.();
  stopSync = null;
  runningFor = null;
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
