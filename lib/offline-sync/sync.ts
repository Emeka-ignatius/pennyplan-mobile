import { debtOutbox, debts, entries, increases, meta, outbox, type DebtOutboxItem, type DebtSyncItem, type OutboxError, type OutboxItem, type PennyPlanDb, type ServerDebtRow, type ServerEntry, type ServerIncrease, type SyncPayload } from "./db";
import { debtFromServer, increaseFromServer } from "./debts-server";
import { shareSync } from "./lock";
import { fromServer } from "./outbox";

/** One result per entry we sent, in the same order (the API's contract). */
export interface SyncResult {
  id: string | null;
  status: "created" | "updated" | "unchanged" | "stale" | "rejected";
  entry?: ServerEntry;
  error?: OutboxError;
}

export interface SendResponse {
  /** the HTTP status of the sync call */
  status: number;
  results?: SyncResult[];
  /** the error body, when the call itself was refused */
  error?: OutboxError;
}

/** How the engine reaches the server. In the app it is `api.ts` here (the shared API client); tests plug in a fake. A request that never completes THROWS. */
export type SendFn = (entries: SyncPayload[]) => Promise<SendResponse>;

/** One result per debt change we sent, in the same order (the API's contract). */
export interface DebtSyncResult {
  id: string | null;
  kind: "debt" | "increase" | null;
  status: "created" | "updated" | "unchanged" | "stale" | "rejected";
  debt?: ServerDebtRow;
  increase?: ServerIncrease;
  error?: OutboxError;
}

export interface SendDebtsResponse {
  status: number;
  results?: DebtSyncResult[];
  error?: OutboxError;
}

export type SendDebtsFn = (items: DebtSyncItem[]) => Promise<SendDebtsResponse>;

/**
 * Where a sync attempt ended up. The screen turns each into calm, specific wording, and none of them lose anything:
 *  - synced:       everything we tried is now on the server (some entries may need the person's attention: see `rejected`)
 *  - needs-signin: the sign-in expired. Nothing was touched; sign in and it resumes from the same queue
 *  - offline:      no signal or the server is busy. Nothing was touched; it will try again
 *  - blocked:      the server refused the call itself (for example, the email is not confirmed yet). Nothing was touched
 *  - busy:         the phone is being handed to another person right now; nothing was sent
 *  - not-owner:    the diary on this phone is not the signed-in person's (native only); nothing was sent
 */
export type SyncOutcome =
  /** `pulled` (native `runSyncCycle` only, set when above 0): how many entries and debts the catch-up changed on the phone */
  | { state: "nothing"; pulled?: number }
  | { state: "synced"; sent: number; rejected: number }
  | { state: "needs-signin"; pending: number }
  | { state: "offline"; pending: number }
  | { state: "blocked"; pending: number; error?: OutboxError }
  | { state: "busy" }
  | { state: "not-owner"; pending: number };

export interface SyncOptions {
  /**
   * The person signed in now. When given, nothing is sent unless the diary on this phone is theirs, checked before every batch.
   * Why (native only): the sign-in token is added to each request when it goes out, so a diary that still belongs to the previous
   * person must never be sent once someone else has signed in. Pass a function that reads the CURRENT signed-in person (null when
   * signed out) so a change of session is seen between batches. `runSyncCycle` always passes it.
   */
  userId?: string | (() => string | null | undefined);
}

export const BATCH_SIZE = 200; // the API's limit per call
const MAX_BATCHES_PER_RUN = 50; // a safety net against a loop that never ends

const isSuccess = (s: SyncResult["status"]) => s === "created" || s === "updated" || s === "unchanged";

/** Everything waiting, entries and debts together. */
const pendingTotal = async (db: PennyPlanDb) => (await outbox.count(db.sql, "pending")) + (await debtOutbox.count(db.sql, "pending"));

const OWNER_KEY = "ownerId";
/** May this diary be sent with the session we have now? Signed out means "needs-signin"; someone else's diary means "not-owner". */
export async function sessionCheck(db: PennyPlanDb, userId: SyncOptions["userId"]): Promise<SyncOutcome | null> {
  if (userId === undefined) return null;
  const who = typeof userId === "function" ? userId() : userId;
  if (!who) return { state: "needs-signin", pending: await pendingTotal(db) };
  if ((await meta.get(db.sql, OWNER_KEY)) !== who) return { state: "not-owner", pending: await pendingTotal(db) };
  return null;
}

async function pendingItems(db: PennyPlanDb, limit: number, holdLinked = false): Promise<OutboxItem[]> {
  const rows = await outbox.all(db.sql, "pending");
  if (!holdLinked) return rows.slice(0, limit);
  // The debts could not be sent this time, so an entry that points at a debt waits (ALL its changes, to keep their order). Everything
  // else goes: a problem with debts must never stop ordinary entries from reaching the server.
  const waiting = new Set(rows.filter((o) => o.payload.debtId).map((o) => o.entryId));
  return rows.filter((o) => !waiting.has(o.entryId)).slice(0, limit);
}

/**
 * Records what the server said about each entry we sent. Everything happens in ONE transaction, and an item is removed from the
 * queue only here, after the server has answered for it. If this step is interrupted (the app is killed, the disk is full) the
 * transaction rolls back, the items stay queued, and they are simply sent again, which is safe because the server treats a repeat
 * as "unchanged".
 */
async function applyResults(db: PennyPlanDb, sent: OutboxItem[], results: SyncResult[]): Promise<{ rejected: number }> {
  let rejected = 0;
  await db.transaction(async (tx) => {
    for (let i = 0; i < sent.length; i++) {
      const item = sent[i];
      const result = results[i];
      if (item.seq === undefined) continue;

      if (result.status === "rejected") {
        rejected++;
        // KEEP it, with the reason, so the person can see and fix it. Never drop an entry silently.
        await outbox.markRejected(tx, item.seq, result.error, item.attempts + 1);
        continue;
      }

      await outbox.acknowledge(tx, item.seq);
      // If the person has edited this entry again since, that newer change is still queued and will go next:
      // do not overwrite the screen with an older answer.
      const stillQueued = await outbox.countFor(tx, item.entryId, "pending");
      if (isSuccess(result.status)) {
        if (stillQueued === 0) await tx.run(`UPDATE entries SET synced = 1 WHERE id = ?`, [item.entryId]);
      } else if (result.status === "stale" && result.entry && stillQueued === 0) {
        // Another device made a newer edit and the server kept it: take the server's version.
        await entries.put(tx, fromServer(result.entry));
      }
    }
  });
  return { rejected };
}

/** The debt twin of `applyResults`: the same rules, on the debt tables. */
async function applyDebtResults(db: PennyPlanDb, sent: DebtOutboxItem[], results: DebtSyncResult[]): Promise<{ rejected: number }> {
  let rejected = 0;
  await db.transaction(async (tx) => {
    for (let i = 0; i < sent.length; i++) {
      const item = sent[i];
      const result = results[i];
      if (item.seq === undefined) continue;

      if (result.status === "rejected") {
        rejected++;
        await debtOutbox.markRejected(tx, item.seq, result.error, item.attempts + 1); // kept, with the reason
        continue;
      }

      await debtOutbox.acknowledge(tx, item.seq);
      const stillQueued = await debtOutbox.countFor(tx, item.itemId, "pending");
      const isIncrease = item.payload.kind === "increase";
      if (result.status === "stale") {
        // Another phone made a newer edit and the server kept it: take the server's version (unless a newer change of ours is queued).
        if (stillQueued === 0 && !isIncrease && result.debt) await debts.put(tx, debtFromServer(result.debt));
        if (stillQueued === 0 && isIncrease && result.increase) await increases.put(tx, increaseFromServer(result.increase));
      } else if (stillQueued === 0) {
        if (isIncrease) await increases.setSynced(tx, item.itemId);
        else await debts.setSynced(tx, item.itemId);
      }
    }
  });
  return { rejected };
}

/**
 * "stop": nothing can be sent at all (no connection, or the sign-in expired), so the entries wait too.
 * "trouble": only the debts could not be sent. The debts stay queued and are tried again; ordinary entries carry on.
 */
type DebtFlush = { state: "done"; sent: number; rejected: number } | { state: "stop"; outcome: SyncOutcome } | { state: "trouble" };

/**
 * Sends the debt queue FIRST. A repayment is an entry that points at a debt, so the debt must reach the server before the entries
 * that point at it. If the debts cannot be sent, nothing is lost: they stay queued, and only the entries that point at a debt wait.
 */
async function flushDebts(db: PennyPlanDb, send: SendDebtsFn, options: SyncOptions): Promise<DebtFlush> {
  let sent = 0;
  let rejected = 0;
  let batchSize = BATCH_SIZE;
  for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch++) {
    const refused = await sessionCheck(db, options.userId);
    if (refused) return { state: "stop", outcome: refused };
    const items = (await debtOutbox.all(db.sql, "pending")).slice(0, batchSize);
    if (items.length === 0) return { state: "done", sent, rejected };

    let response: SendDebtsResponse;
    try {
      response = await send(items.map((i) => i.payload));
    } catch {
      return { state: "stop", outcome: { state: "offline", pending: await pendingTotal(db) } };
    }
    if (response.status === 401) return { state: "stop", outcome: { state: "needs-signin", pending: await pendingTotal(db) } };
    if (response.status === 413 && items.length > 1) {
      batchSize = Math.max(1, Math.floor(items.length / 2));
      continue;
    }
    // Any other answer is a problem with the debts alone. Say nothing alarming: the debts wait and are tried again, and the
    // entries are not held up by them.
    if (response.status !== 200 || !response.results || response.results.length !== items.length) return { state: "trouble" };

    const applied = await applyDebtResults(db, items, response.results);
    sent += items.length;
    rejected += applied.rejected;
  }
  return { state: "done", sent, rejected };
}

/** The queue, sent once, with no lock. Only `syncOutbox` and `runSyncCycle` call it, each inside the lock. */
export async function runOutbox(db: PennyPlanDb, send: SendFn, sendDebts?: SendDebtsFn, options: SyncOptions = {}): Promise<SyncOutcome> {
  let sent = 0;
  let rejected = 0;
  let batchSize = BATCH_SIZE;
  let holdLinked = false;

  if (sendDebts) {
    const debtRun = await flushDebts(db, sendDebts, options);
    if (debtRun.state === "stop") return debtRun.outcome;
    if (debtRun.state === "trouble") holdLinked = true;
    else {
      sent += debtRun.sent;
      rejected += debtRun.rejected;
    }
  }

  for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch++) {
    const refused = await sessionCheck(db, options.userId);
    if (refused) return refused;
    const items = await pendingItems(db, batchSize, holdLinked);
    if (items.length === 0) return sent === 0 && rejected === 0 ? { state: "nothing" } : { state: "synced", sent, rejected };

    let response: SendResponse;
    try {
      response = await send(items.map((i) => i.payload));
    } catch {
      // The request never completed: no signal, or the connection dropped. Nothing was changed on our side.
      return { state: "offline", pending: await pendingTotal(db) };
    }
    const pending = () => pendingTotal(db);

    if (response.status === 401) return { state: "needs-signin", pending: await pending() };

    if (response.status === 413 && items.length > 1) {
      batchSize = Math.max(1, Math.floor(items.length / 2)); // too big at once: halve it and try again
      continue;
    }
    if (response.status === 408 || response.status === 429 || response.status >= 500) return { state: "offline", pending: await pending() };

    if (response.status !== 200 || !response.results) {
      // The call itself was refused (for example 403 until the email is confirmed). Not the entries' fault: keep all.
      return { state: "blocked", pending: await pending(), error: response.error };
    }
    // The contract is one result per entry, in order. If that is not what we got, trust none of it.
    if (response.results.length !== items.length) return { state: "offline", pending: await pending() };

    const applied = await applyResults(db, items, response.results);
    sent += items.length;
    rejected += applied.rejected;
  }
  return { state: "synced", sent, rejected };
}

/**
 * Sends the queue to the server: debts first, then entries. Safe to call as often as you like: if a sync is already running,
 * callers share it, so two syncs never run at once (open, reconnect, foreground and "Send now" may all fire together).
 */
export function syncOutbox(db: PennyPlanDb, send: SendFn, sendDebts?: SendDebtsFn, options: SyncOptions = {}): Promise<SyncOutcome> {
  return shareSync(db, () => runOutbox(db, send, sendDebts, options));
}
