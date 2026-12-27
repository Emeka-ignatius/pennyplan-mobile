import { subscribeSyncChanges } from "@/lib/auth/phone";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry } from "@/lib/offline-sync/outbox";
import { getEntry } from "@/lib/offline-sync/read";
import { readText } from "@/lib/queries/onboarding";

import { draftFromCapture, offlineDraft, type FirstDraft } from "./first-spend-draft";

/**
 * "Log it" on the first-spend step (the web's `FirstSpend.log`): use the read-back already on screen, or read the words
 * now, or (no signal) take the first amount typed. The entry goes into the phone's diary and outbox first (a client
 * UUID, committed before any network call), so it works with no signal and is never lost.
 */
export type LogOutcome = { ok: true; entryId: string; captureId: string | null } | { ok: false; reason: "no-amount" };

export interface LogDeps {
  read: typeof readText;
  create: typeof createEntry;
}
const REAL: LogDeps = { read: readText, create: createEntry };

export async function logFirstSpend(
  { db, typed, draft, defaultAccountId }: { db: PennyPlanDb; typed: string; draft: FirstDraft | null; defaultAccountId: string | null },
  deps: LogDeps = REAL,
): Promise<LogOutcome> {
  const words = typed.trim();
  if (!words) return { ok: false, reason: "no-amount" };
  let card = draft;
  if (!card) {
    try {
      card = draftFromCapture(await deps.read(words));
    } catch {
      card = offlineDraft(words); // no signal: keep the words and the number found
    }
  }
  if (!card) return { ok: false, reason: "no-amount" };
  const entry = await deps.create(db, {
    type: card.type,
    amountKobo: card.amountKobo,
    occurredAt: card.occurredAt,
    categoryId: card.categoryId,
    accountId: card.accountId ?? defaultAccountId,
    note: card.note,
    counterparty: card.counterparty,
    confidence: card.confidence,
  });
  return { ok: true, entryId: entry.id, captureId: card.captureId };
}

/**
 * How long after "Log it" a send that reached the account still earns the "Saved" toast. Before, the screen waited for one send it
 * started itself; now the sync triggers send (`requestSync()`), and this is the same wait with an end to it. A later send still
 * happens, quietly.
 */
export const SAVED_NOTICE_MS = 60_000;

export interface SyncedDeps {
  onSyncChange: typeof subscribeSyncChanges;
  read: typeof getEntry;
}
const REAL_SYNCED: SyncedDeps = { onSyncChange: subscribeSyncChanges, read: getEntry };

/**
 * Calls `onSynced` once, when the entry is in the diary marked as reached the server (checked after each sync that sent something,
 * as quick add's `noticeSent` does), within `withinMs`. Not if it was deleted (Undo). Subscribe BEFORE `requestSync()` so a quick
 * send is not missed. Returns the function that stops watching. Not tied to the screen: setup ends and Home shows meanwhile, and
 * the toast lives at the root.
 */
export function whenSynced(db: PennyPlanDb, entryId: string, onSynced: () => void, withinMs = SAVED_NOTICE_MS, deps: SyncedDeps = REAL_SYNCED): () => void {
  let done = false;
  let unsubscribe: () => void = () => undefined;
  const stop = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    unsubscribe();
  };
  const check = async () => {
    if (done) return;
    try {
      const entry = await deps.read(db, entryId);
      if (done || !entry || entry.deleted || !entry.synced) return;
      stop();
      onSynced();
    } catch {
      // the diary could not be read this time; the next sync checks again
    }
  };
  const timer = setTimeout(stop, withinMs);
  unsubscribe = deps.onSyncChange(() => void check());
  return stop;
}
