import { computeDebt, type DebtFigures } from "@/lib/debts/debt-math";

import { debtOutbox, debts, entries, increases, outbox, type DebtOutboxItem, type DebtSyncItem, type LocalDebt, type LocalEntry, type LocalIncrease, type PennyPlanDb } from "./db";
import { createEntry, MAX_AMOUNT_KOBO, newId, nextTime, nowIso, queued } from "./outbox";
import { placeholders, type Queryable } from "./sql";

/**
 * Debts on this phone (docs/v2/SPEC_DEBTS.md). Same promise as entries: every change is saved here FIRST, in one all-or-nothing
 * step, and queued for the server, so it all works with no signal. What is left of a debt, and its status, are never stored: they
 * are worked out from the debt, its "borrowed more" rows and the entries that repay it (`lib/debts/debt-math.ts`).
 *
 * A repayment is an ordinary entry that carries the debt's id, so undo, edit and delete are the ordinary entry operations.
 */
export const MAX_DEBTS = 200;

/** What went wrong, as a code the screen turns into its own words (screen text always comes from the copy files). */
export type DebtProblem = "name" | "amount" | "date" | "tooMany" | "tooBig" | "gone";

export class DebtInputError extends Error {
  constructor(
    message: string,
    readonly problem: DebtProblem = "amount",
  ) {
    super(message);
  }
}

/** Today as the person sees it, "2026-11-05". A plain day, so a time zone can never move it. */
export const localDay = (at: Date = new Date()): string => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;

const cleanName = (value: string): string => {
  const name = value.trim();
  if (name.length < 2 || name.length > 40) throw new DebtInputError("The name must be 2 to 40 characters.", "name");
  return name;
};
const assertAmount = (kobo: number) => {
  if (!Number.isInteger(kobo) || kobo <= 0 || kobo > MAX_AMOUNT_KOBO) throw new DebtInputError("The amount must be a whole number of kobo, more than zero.", "amount");
};
const assertDay = (day: string) => {
  const d = new Date(`${day}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(d.getTime()) || !d.toISOString().startsWith(day)) throw new DebtInputError("The date must be a real day like 2026-12-01.", "date");
};
const cleanNote = (value?: string | null) => value?.trim() || null;

// ------------------------------------------------------------------------------ what goes to the server

const debtPayload = (d: LocalDebt): DebtSyncItem => ({
  kind: "debt",
  id: d.id,
  direction: d.direction,
  personName: d.personName,
  initialKobo: d.initialKobo,
  dueOn: d.dueOn,
  note: d.note,
  forgivenAt: d.forgivenAt,
  celebratedAt: d.celebratedAt,
  clientUpdatedAt: d.clientUpdatedAt,
  deleted: d.deleted,
});

const increasePayload = (i: LocalIncrease): DebtSyncItem => ({
  kind: "increase",
  id: i.id,
  debtId: i.debtId,
  amountKobo: i.amountKobo,
  addedOn: i.addedOn,
  note: i.note,
  clientUpdatedAt: i.clientUpdatedAt,
  deleted: i.deleted,
});

const queuedDebt = (d: LocalDebt): DebtOutboxItem => ({ itemId: d.id, payload: debtPayload(d), createdAt: nowIso(), status: "pending", attempts: 0 });
const queuedIncrease = (i: LocalIncrease): DebtOutboxItem => ({ itemId: i.id, payload: increasePayload(i), createdAt: nowIso(), status: "pending", attempts: 0 });

async function totalFor(q: Queryable, debt: LocalDebt): Promise<number> {
  const row = await q.first<{ n: number | null }>(`SELECT SUM(amount_kobo) AS n FROM debt_increases WHERE debt_id = ? AND deleted = 0`, [debt.id]);
  return debt.initialKobo + (row?.n ?? 0);
}

const live = async (q: Queryable, id: string): Promise<LocalDebt> => {
  const debt = await debts.get(q, id);
  if (!debt || debt.deleted) throw new DebtInputError("That debt no longer exists.", "gone");
  return debt;
};

// ------------------------------------------------------------------------------ changing debts

export interface NewDebt {
  personName: string;
  initialKobo: number;
  dueOn?: string | null;
  note?: string | null;
  direction?: LocalDebt["direction"];
}

export async function createDebt(db: PennyPlanDb, input: NewDebt): Promise<LocalDebt> {
  assertAmount(input.initialKobo);
  if (input.dueOn) assertDay(input.dueOn);
  const debt: LocalDebt = {
    id: newId(),
    direction: input.direction ?? "I_OWE",
    personName: cleanName(input.personName),
    initialKobo: input.initialKobo,
    dueOn: input.dueOn || null,
    note: cleanNote(input.note),
    forgivenAt: null,
    celebratedAt: null,
    clientUpdatedAt: nowIso(),
    deleted: false,
    synced: false,
  };
  await db.transaction(async (tx) => {
    const open = (await tx.first<{ n: number }>(`SELECT COUNT(*) AS n FROM debts WHERE deleted = 0`))?.n ?? 0;
    if (open >= MAX_DEBTS) throw new DebtInputError("You can keep up to 200 debts. Clear or delete one to add another.", "tooMany");
    await debts.add(tx, debt);
    await debtOutbox.add(tx, queuedDebt(debt));
  });
  return debt;
}

export type DebtChanges = Partial<Pick<NewDebt, "personName" | "initialKobo" | "dueOn" | "note">>;

async function saveDebt(db: PennyPlanDb, id: string, change: (tx: Queryable, d: LocalDebt) => Promise<Partial<LocalDebt>> | Partial<LocalDebt>): Promise<LocalDebt> {
  return db.transaction(async (tx) => {
    const existing = await live(tx, id);
    const next: LocalDebt = { ...existing, ...(await change(tx, existing)), clientUpdatedAt: nextTime(existing.clientUpdatedAt), synced: false };
    await debts.put(tx, next);
    await debtOutbox.dropRejected(tx, id);
    await debtOutbox.add(tx, queuedDebt(next));
    return next;
  });
}

export const editDebt = (db: PennyPlanDb, id: string, changes: DebtChanges) =>
  saveDebt(db, id, async (tx, d) => {
    const patch: Partial<LocalDebt> = {};
    if (changes.personName !== undefined) patch.personName = cleanName(changes.personName);
    if (changes.dueOn !== undefined) {
      if (changes.dueOn) assertDay(changes.dueOn);
      patch.dueOn = changes.dueOn || null;
    }
    if (changes.note !== undefined) patch.note = cleanNote(changes.note);
    if (changes.initialKobo !== undefined) {
      assertAmount(changes.initialKobo);
      const total = (await totalFor(tx, d)) - d.initialKobo + changes.initialKobo;
      if (total > MAX_AMOUNT_KOBO) throw new DebtInputError("That is more than PennyPlan can keep for one debt.", "tooBig");
      patch.initialKobo = changes.initialKobo;
    }
    return patch;
  });

/** Closes the debt without paying it all. It is never counted as paid. */
export const forgiveDebt = (db: PennyPlanDb, id: string) => saveDebt(db, id, () => ({ forgivenAt: nowIso() }));
export const reopenDebt = (db: PennyPlanDb, id: string) => saveDebt(db, id, () => ({ forgivenAt: null }));
/** The "cleared" moment was shown. Saved so no other phone shows it again. */
export const markCelebrated = (db: PennyPlanDb, id: string) => saveDebt(db, id, () => ({ celebratedAt: nowIso() }));

/**
 * Deletes a debt. By default its repayments stay in the diary as ordinary spending and only the link goes (the server does the same).
 * With `removePayments` they are deleted too, in the same all-or-nothing step.
 */
export async function deleteDebt(db: PennyPlanDb, id: string, options: { removePayments?: boolean } = {}): Promise<void> {
  await db.transaction(async (tx) => {
    const existing = await debts.get(tx, id);
    if (!existing || existing.deleted) return; // deleting twice is fine
    const next: LocalDebt = { ...existing, deleted: true, synced: false, clientUpdatedAt: nextTime(existing.clientUpdatedAt) };
    await debts.put(tx, next);
    await debtOutbox.dropRejected(tx, id);
    await debtOutbox.add(tx, queuedDebt(next));

    for (const e of await entries.where(tx, `WHERE debt_id = ?`, [id])) {
      if (options.removePayments && !e.deleted) {
        const gone: LocalEntry = { ...e, deleted: true, synced: false, clientUpdatedAt: nextTime(e.clientUpdatedAt) };
        await entries.put(tx, gone);
        await outbox.add(tx, queued(gone));
      } else {
        // The server clears the link when it gets the deleted debt, so only the phone's copy changes: nothing to send.
        await entries.put(tx, { ...e, debtId: null });
      }
    }
  });
}

// ------------------------------------------------------------------------------ borrowed more

export interface NewIncrease {
  amountKobo: number;
  addedOn?: string;
  note?: string | null;
}

export async function addIncrease(db: PennyPlanDb, debtId: string, input: NewIncrease): Promise<LocalIncrease> {
  assertAmount(input.amountKobo);
  if (input.addedOn) assertDay(input.addedOn);
  return db.transaction(async (tx) => {
    const debt = await live(tx, debtId);
    if ((await totalFor(tx, debt)) + input.amountKobo > MAX_AMOUNT_KOBO) throw new DebtInputError("That is more than PennyPlan can keep for one debt.", "tooBig");
    const increase: LocalIncrease = {
      id: newId(),
      debtId,
      amountKobo: input.amountKobo,
      addedOn: input.addedOn ?? localDay(),
      note: cleanNote(input.note),
      clientUpdatedAt: nowIso(),
      deleted: false,
      synced: false,
    };
    await increases.add(tx, increase);
    await debtOutbox.add(tx, queuedIncrease(increase));
    return increase;
  });
}

async function setIncreaseDeleted(db: PennyPlanDb, id: string, deleted: boolean): Promise<void> {
  await db.transaction(async (tx) => {
    const existing = await increases.get(tx, id);
    if (!existing || existing.deleted === deleted) return;
    if (!deleted) {
      const debt = await live(tx, existing.debtId);
      if ((await totalFor(tx, debt)) + existing.amountKobo > MAX_AMOUNT_KOBO) throw new DebtInputError("That is more than PennyPlan can keep for one debt.", "tooBig");
    }
    const next: LocalIncrease = { ...existing, deleted, synced: false, clientUpdatedAt: nextTime(existing.clientUpdatedAt) };
    await increases.put(tx, next);
    await debtOutbox.dropRejected(tx, id);
    await debtOutbox.add(tx, queuedIncrease(next));
  });
}

/** Undo for "borrowed more". Queued like any other change. */
export const undoIncrease = (db: PennyPlanDb, id: string) => setIncreaseDeleted(db, id, true);
export const restoreIncrease = (db: PennyPlanDb, id: string) => setIncreaseDeleted(db, id, false);

// ------------------------------------------------------------------------------ repayments

export interface NewRepayment {
  amountKobo: number;
  occurredAt?: string;
  accountId?: string | null;
  note?: string | null;
}

/**
 * Records a repayment: ONE ordinary entry that carries the debt's id. Asking first when it is more than what is left is the
 * screen's job (`overpaidBy`); a payment the person really made is never refused.
 */
export async function recordRepayment(db: PennyPlanDb, debtId: string, input: NewRepayment): Promise<LocalEntry> {
  const debt = await live(db.sql, debtId);
  return createEntry(db, {
    type: debt.direction === "I_OWE" ? "EXPENSE" : "INCOME",
    amountKobo: input.amountKobo,
    occurredAt: input.occurredAt,
    accountId: input.accountId,
    note: input.note,
    counterparty: debt.personName,
    debtId,
  });
}

/** How much a payment is more than what is left (0 when it fits). Used to ask before saving, never to refuse. */
export const overpaidBy = (remainingKobo: number, amountKobo: number): number => Math.max(0, amountKobo - remainingKobo);

// ------------------------------------------------------------------------------ reading

/** A debt with its "borrowed more" rows and everything worked out from them. */
export interface DebtView {
  debt: LocalDebt;
  increases: LocalIncrease[];
  figures: DebtFigures;
}

const viewsOf = (list: LocalDebt[], more: LocalIncrease[], repayments: LocalEntry[]): DebtView[] =>
  list.map((debt) => {
    const own = more.filter((i) => i.debtId === debt.id).sort((a, b) => a.addedOn.localeCompare(b.addedOn));
    const paid = repayments.filter((e) => e.debtId === debt.id).map((e) => ({ amountKobo: e.amountKobo, occurredAt: new Date(e.occurredAt) }));
    return { debt, increases: own, figures: computeDebt({ initialKobo: debt.initialKobo, forgivenAt: debt.forgivenAt ? new Date(debt.forgivenAt) : null }, own.map((i) => i.amountKobo), paid) };
  });

/** Every debt that is not deleted, with what is owed, paid and left worked out (never stored). */
export async function listDebts(db: PennyPlanDb): Promise<DebtView[]> {
  const list = await debts.where(db.sql, `WHERE deleted = 0`);
  if (list.length === 0) return [];
  const ids = list.map((d) => d.id);
  const [more, repayments] = await Promise.all([
    increases.where(db.sql, `WHERE deleted = 0 AND debt_id IN (${placeholders(ids.length)})`, ids),
    entries.where(db.sql, `WHERE deleted = 0 AND debt_id IN (${placeholders(ids.length)})`, ids),
  ]);
  return viewsOf(list, more, repayments);
}

/** One debt with its figures, or null when it is not there (or deleted). */
export async function getDebtView(db: PennyPlanDb, id: string): Promise<DebtView | null> {
  const debt = await debts.get(db.sql, id);
  if (!debt || debt.deleted) return null;
  const [more, repayments] = await Promise.all([increases.where(db.sql, `WHERE deleted = 0 AND debt_id = ?`, [id]), entries.where(db.sql, `WHERE deleted = 0 AND debt_id = ? ORDER BY occurred_at DESC`, [id])]);
  return viewsOf([debt], more, repayments)[0];
}

/** The entries that repay one debt, newest first (for the debt's sheet). */
export async function repaymentsFor(db: PennyPlanDb, debtId: string): Promise<LocalEntry[]> {
  return entries.where(db.sql, `WHERE deleted = 0 AND debt_id = ? ORDER BY occurred_at DESC, id DESC`, [debtId]);
}

/** Open debts the way the page lists them: earliest due date first (no date last), then the smallest amount left, then by name. */
export function sortOpenDebts(views: DebtView[]): DebtView[] {
  const due = (v: DebtView) => v.debt.dueOn ?? "9999-12-31";
  return [...views].sort((a, b) => due(a).localeCompare(due(b)) || a.figures.remainingKobo - b.figures.remainingKobo || a.debt.personName.localeCompare(b.debt.personName));
}

export async function rejectedDebtItems(db: PennyPlanDb): Promise<DebtOutboxItem[]> {
  return debtOutbox.all(db.sql, "rejected");
}
