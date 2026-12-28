import * as Crypto from "expo-crypto";

import { businessProblems, isDrawTwin, TYPE_FOR_KIND } from "@/lib/business/business-fields";
import { DEBT_REPAYMENT_CATEGORY_ID } from "@/lib/debts/constants";

import { debtOutbox, entries, outbox, type LocalEntry, type OutboxItem, type PennyPlanDb, type ServerEntry, type SyncPayload } from "./db";
import { savedCategoryKind } from "./lookups";
import type { Queryable } from "./sql";

/** The API's limits, checked here too so a bad entry is caught before it ever reaches the queue. */
export const MAX_AMOUNT_KOBO = 2_000_000_000;

export interface NewEntry {
  type: "EXPENSE" | "INCOME";
  amountKobo: number;
  occurredAt?: string;
  categoryId?: string | null;
  accountId?: string | null;
  note?: string | null;
  counterparty?: string | null;
  /** The debt this entry repays. A linked expense always gets the debt repayment category, as on the server. */
  debtId?: string | null;
  /** Makes it a business entry. The kind decides the type; a COST needs a category. A business entry has no personal category and no debt. */
  businessKind?: LocalEntry["businessKind"];
  businessCategory?: LocalEntry["businessCategory"];
  source?: LocalEntry["source"];
  confidence?: number | null;
}

export class EntryInputError extends Error {}

/** A client UUID, made on the phone before anything is saved or sent. */
export const newId = (): string => globalThis.crypto?.randomUUID?.() ?? Crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

/** A clock that never goes backwards for one entry, so a later edit always has a later time. */
export const nextTime = (previous?: string) => {
  const t = Math.max(Date.now(), previous ? Date.parse(previous) + 1 : 0);
  return new Date(t).toISOString();
};

/**
 * The moment the money moved, in the one format the store sorts by ("2026-12-26T09:30:00.000Z"). Native only: the web keeps what
 * it was given; here the day lists are SQL range queries, so every stored moment must be in the same format. Same instant either way.
 */
const moment = (value: string): string => {
  const t = Date.parse(value);
  if (Number.isNaN(t)) throw new EntryInputError("The date must be a real moment.");
  return new Date(t).toISOString();
};

function assertValid(e: { amountKobo: number; type: string }) {
  if (!Number.isInteger(e.amountKobo) || e.amountKobo <= 0 || e.amountKobo > MAX_AMOUNT_KOBO) {
    throw new EntryInputError("The amount must be a whole number of kobo, more than zero.");
  }
  if (e.type !== "EXPENSE" && e.type !== "INCOME") throw new EntryInputError("The type must be EXPENSE or INCOME.");
}

/** The same rules the server applies to a business entry, so one it would refuse never reaches the queue. */
function assertBusinessValid(e: { type: "EXPENSE" | "INCOME"; businessKind?: LocalEntry["businessKind"]; businessCategory?: LocalEntry["businessCategory"] }) {
  const problems = businessProblems(e);
  if (problems.length > 0) throw new EntryInputError(problems[0]);
}

export const toPayload = (e: LocalEntry): SyncPayload => ({
  id: e.id,
  type: e.type,
  amountKobo: e.amountKobo,
  occurredAt: e.occurredAt,
  categoryId: e.categoryId,
  accountId: e.accountId,
  note: e.note,
  counterparty: e.counterparty,
  debtId: e.debtId ?? null,
  // Always sent, null for a personal entry: the server replaces the whole entry, so leaving them out would turn a business entry personal.
  businessKind: e.businessKind ?? null,
  businessCategory: e.businessCategory ?? null,
  source: e.source,
  confidence: e.confidence,
  clientUpdatedAt: e.clientUpdatedAt,
  deleted: e.deleted,
});

/**
 * A category known to be for the other kind of entry is dropped (the entry is kept, with no category): the server refuses an
 * expense with an income category, and a refused entry is worse than an uncategorised one. A category the phone does not know
 * is kept; the server is the last word. Native only (28 Dec 2026, after the owner's refused "From Opay" entry).
 */
async function fitCategory(q: Queryable, e: LocalEntry): Promise<LocalEntry> {
  if (!e.categoryId) return e;
  const kind = await savedCategoryKind(q, e.categoryId);
  return kind && kind !== e.type ? { ...e, categoryId: null } : e;
}

export const queued = (e: LocalEntry): OutboxItem => ({ entryId: e.id, payload: toPayload(e), createdAt: nowIso(), status: "pending", attempts: 0 });

/**
 * Saves an entry on the phone AND queues it for the server, in one all-or-nothing step. Works with no signal. The id is made here,
 * before anything else, and the entry is committed to the phone before any network call can happen.
 */
export async function createEntry(db: PennyPlanDb, input: NewEntry): Promise<LocalEntry> {
  assertValid(input);
  const businessKind = input.businessKind ?? null;
  const businessCategory = businessKind === "COST" ? (input.businessCategory ?? null) : null;
  if (input.businessKind || input.businessCategory) assertBusinessValid({ type: input.type, businessKind, businessCategory: input.businessCategory });
  // A business entry has no personal category and no debt, as on the server.
  const debtId = businessKind ? null : (input.debtId ?? null);
  const made: LocalEntry = {
    id: newId(),
    type: input.type,
    amountKobo: input.amountKobo,
    categoryId: businessKind ? null : debtId && input.type === "EXPENSE" ? DEBT_REPAYMENT_CATEGORY_ID : (input.categoryId ?? null),
    accountId: input.accountId ?? null,
    occurredAt: input.occurredAt ? moment(input.occurredAt) : nowIso(),
    note: input.note?.trim() || null,
    counterparty: input.counterparty?.trim() || null,
    debtId,
    businessKind,
    businessCategory,
    source: input.source ?? "MANUAL",
    confidence: input.confidence ?? null,
    clientUpdatedAt: nowIso(),
    deleted: false,
    synced: false,
  };
  return db.transaction(async (tx) => {
    const entry = await fitCategory(tx, made);
    await entries.add(tx, entry);
    await outbox.add(tx, queued(entry));
    return entry;
  });
}

export type EntryChanges = Partial<Pick<NewEntry, "type" | "amountKobo" | "occurredAt" | "categoryId" | "accountId" | "note" | "counterparty" | "debtId" | "businessKind" | "businessCategory">>;

/** Last write wins: the edit gets a later time than the one it replaces, and the whole entry is queued again. */
export async function editEntry(db: PennyPlanDb, id: string, changes: EntryChanges): Promise<LocalEntry> {
  return db.transaction(async (tx) => {
    const existing = await entries.get(tx, id);
    if (!existing || existing.deleted) throw new EntryInputError("That entry no longer exists.");
    // The personal side of a business withdrawal is the business's to change: edit the withdrawal and it follows.
    if (isDrawTwin(existing)) throw new EntryInputError("This entry follows a withdrawal from your business. Change the withdrawal instead.");
    let next: LocalEntry = {
      ...existing,
      // Same as the server: a new kind alone brings its type; null moves the entry back to personal and keeps the type it has.
      ...(changes.businessKind && changes.type === undefined && { type: TYPE_FOR_KIND[changes.businessKind] }),
      ...(changes.type !== undefined && { type: changes.type }),
      ...(changes.amountKobo !== undefined && { amountKobo: changes.amountKobo }),
      ...(changes.occurredAt !== undefined && { occurredAt: moment(changes.occurredAt) }),
      ...(changes.categoryId !== undefined && { categoryId: changes.categoryId }),
      ...(changes.accountId !== undefined && { accountId: changes.accountId }),
      ...(changes.note !== undefined && { note: changes.note?.trim() || null }),
      ...(changes.counterparty !== undefined && { counterparty: changes.counterparty?.trim() || null }),
      ...(changes.debtId !== undefined && { debtId: changes.debtId }),
      ...(changes.businessKind !== undefined && { businessKind: changes.businessKind }),
      ...(changes.businessCategory !== undefined && { businessCategory: changes.businessCategory }),
      clientUpdatedAt: nextTime(existing.clientUpdatedAt),
      synced: false,
    };
    // Only a COST keeps a category, as on the server (changing the kind away from COST clears it).
    if (next.businessKind !== "COST") next.businessCategory = null;
    if (next.businessKind) {
      assertBusinessValid(next);
      next.categoryId = null;
      next.debtId = null;
    }
    // Same rule as the server: while an entry repays a debt it keeps the debt repayment category, whatever was asked for.
    if (next.debtId && next.type === "EXPENSE") next.categoryId = DEBT_REPAYMENT_CATEGORY_ID;
    // Switching Spent/Received drops a category of the other kind (how a refused "wrong kind" entry is fixed).
    next = await fitCategory(tx, next);
    assertValid(next);
    await entries.put(tx, next);
    await outbox.dropRejected(tx, id); // the corrected version replaces the one the server refused
    await outbox.add(tx, queued(next));
    return next;
  });
}

/** A deletion is just another change: the entry is marked deleted and a tombstone is queued for the server. */
export async function removeEntry(db: PennyPlanDb, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const existing = await entries.get(tx, id);
    if (!existing || existing.deleted) return; // deleting twice is fine
    if (isDrawTwin(existing)) throw new EntryInputError("This entry follows a withdrawal from your business. Delete the withdrawal instead.");
    const next: LocalEntry = { ...existing, deleted: true, synced: false, clientUpdatedAt: nextTime(existing.clientUpdatedAt) };
    await entries.put(tx, next);
    await outbox.dropRejected(tx, id);
    await outbox.add(tx, queued(next));
  });
}

/** Brings back an entry that was just deleted (the Undo after a delete). Queued like any other change. */
export async function restoreEntry(db: PennyPlanDb, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const existing = await entries.get(tx, id);
    if (!existing || !existing.deleted) return;
    const next: LocalEntry = { ...existing, deleted: false, synced: false, clientUpdatedAt: nextTime(existing.clientUpdatedAt) };
    await entries.put(tx, next);
    await outbox.add(tx, queued(next));
  });
}

/** Turns the server's version of an entry into the local shape. */
export const fromServer = (s: ServerEntry): LocalEntry => ({
  id: s.id,
  type: s.type as LocalEntry["type"],
  amountKobo: s.amountKobo,
  categoryId: s.categoryId,
  accountId: s.accountId,
  occurredAt: new Date(s.occurredAt).toISOString(),
  note: s.note,
  counterparty: s.counterparty,
  debtId: s.debtId ?? null,
  businessKind: s.businessKind ?? null,
  businessCategory: s.businessCategory ?? null,
  source: (s.source === "IMPORT" ? "MANUAL" : s.source) as LocalEntry["source"],
  confidence: s.confidence,
  clientUpdatedAt: new Date(s.clientUpdatedAt).toISOString(),
  deleted: s.deletedAt !== null,
  synced: true,
});

// ------------------------------------------------------------------------------ reading

/**
 * Which entries a screen is about. Every personal screen asks for "personal" and so never sees business money; the business
 * screens ask for "business"; "all" is only for work on the diary itself. A row with no `businessKind` is personal.
 */
export type EntryScope = "personal" | "business" | "all";

export const inScope = (e: Pick<LocalEntry, "businessKind">, scope: EntryScope) => scope === "all" || (scope === "business") === Boolean(e.businessKind);

/** The SQL twin of `inScope`. */
export const scopeSql = (scope: EntryScope) => (scope === "all" ? "1 = 1" : scope === "business" ? "business_kind IS NOT NULL" : "business_kind IS NULL");

/** The newest entries first, skipping deleted ones. The default is "personal", so a screen that forgets to choose shows no business money. */
export async function recentEntries(db: PennyPlanDb, limit = 50, scope: EntryScope = "personal"): Promise<LocalEntry[]> {
  return entries.where(db.sql, `WHERE deleted = 0 AND ${scopeSql(scope)} ORDER BY occurred_at DESC, id DESC LIMIT ?`, [limit]);
}

/** Entries not yet on the server (waiting or refused), newest first, personal and business both: the session-expired screen lists a few. Read only. */
export async function waitingEntries(db: PennyPlanDb, limit = 2): Promise<LocalEntry[]> {
  return entries.where(db.sql, "WHERE deleted = 0 AND synced = 0 ORDER BY occurred_at DESC, id DESC LIMIT ?", [limit]);
}

export interface OutboxCounts {
  pending: number;
  rejected: number;
}

/** What is waiting to send, entries and debts together: to the person it is one pile of unsent work. */
export async function outboxCounts(db: PennyPlanDb): Promise<OutboxCounts> {
  const row = await db.sql.first<{ pending: number; rejected: number }>(
    `SELECT
       (SELECT COUNT(*) FROM outbox WHERE status = 'pending') + (SELECT COUNT(*) FROM debt_outbox WHERE status = 'pending') AS pending,
       (SELECT COUNT(*) FROM outbox WHERE status = 'rejected') + (SELECT COUNT(*) FROM debt_outbox WHERE status = 'rejected') AS rejected`,
  );
  return { pending: row?.pending ?? 0, rejected: row?.rejected ?? 0 };
}

/** Everything that has not reached the server, waiting or refused, in both queues. Signing out or switching person must never discard this silently. */
export async function unsyncedCount(db: PennyPlanDb): Promise<number> {
  return (await outbox.count(db.sql)) + (await debtOutbox.count(db.sql));
}

export async function hasUnsynced(db: PennyPlanDb): Promise<boolean> {
  return (await unsyncedCount(db)) > 0;
}

export async function rejectedItems(db: PennyPlanDb): Promise<OutboxItem[]> {
  return outbox.all(db.sql, "rejected");
}
