import { useQuery } from "@tanstack/react-query";

import type { LocalEntry } from "@/lib/offline-sync/db";
import {
  addIncrease,
  createDebt,
  deleteDebt,
  editDebt,
  forgiveDebt,
  getDebtView,
  listDebts,
  markCelebrated,
  recordRepayment,
  reopenDebt,
  repaymentsFor,
  undoIncrease,
  type DebtChanges,
  type DebtView,
  type NewDebt,
  type NewIncrease,
  type NewRepayment,
} from "@/lib/offline-sync/debts";
import { removeEntry } from "@/lib/offline-sync/outbox";
import { getDb } from "@/lib/offline-sync/runtime";
import { keys } from "@/lib/query/keys";

/**
 * My Debts' reads and writes. Everything is read from the PHONE's diary (`lib/offline-sync/debts.ts`), never from the API, so the
 * screens open at once and work with no signal (SPEC_DEBTS section 8). Every change is saved on the phone first, in one step with
 * its outbox row and a client UUID, and sent by the sync (debts before entries). A repayment is an ordinary entry that carries the
 * debt's id, so its Undo is the ordinary entry delete.
 *
 * What is left and the status are never stored: `listDebts` / `getDebtView` work them out with `lib/debts/debt-math.ts`.
 */

const local = { networkMode: "always" as const, staleTime: 0, retry: false };

/** Every debt that is not deleted, with owed, paid and left worked out. */
export const debtsQuery = {
  queryKey: keys.debts,
  queryFn: async (): Promise<DebtView[]> => listDebts(await getDb()),
  ...local,
};

export const useDebts = () => useQuery(debtsQuery);

export interface DebtDetail {
  view: DebtView;
  /** the entries that repay it, newest first */
  payments: LocalEntry[];
}

/** One debt with its repayments, or null when it is not on the phone (deleted here or on another phone). */
export const useDebt = (id: string) =>
  useQuery({
    queryKey: keys.debt(id),
    queryFn: async (): Promise<DebtDetail | null> => {
      const db = await getDb();
      const view = await getDebtView(db, id);
      return view ? { view, payments: await repaymentsFor(db, id) } : null;
    },
    ...local,
  });

// ------------------------------------------------------------------------------ writes (each saved on the phone, then queued)

export async function addDebt(input: NewDebt) {
  const debt = await createDebt(await getDb(), input);
  // TODO(sync-core): requestSync()
  return debt;
}

/** "Add to it": more borrowed from someone already owed. */
export async function addToDebt(debtId: string, input: NewIncrease) {
  const increase = await addIncrease(await getDb(), debtId, input);
  // TODO(sync-core): requestSync()
  return increase;
}

/** "Take that back" after "Borrowed more". */
export async function takeBackIncrease(increaseId: string) {
  await undoIncrease(await getDb(), increaseId);
  // TODO(sync-core): requestSync()
}

export async function payDebt(debtId: string, input: NewRepayment) {
  const entry = await recordRepayment(await getDb(), debtId, input);
  // TODO(sync-core): requestSync()
  return entry;
}

/** Undo for a payment: the ordinary entry delete, queued like any other. */
export async function undoPayment(entryId: string) {
  await removeEntry(await getDb(), entryId);
  // TODO(sync-core): requestSync()
}

export async function changeDebt(id: string, changes: DebtChanges) {
  const debt = await editDebt(await getDb(), id, changes);
  // TODO(sync-core): requestSync()
  return debt;
}

export async function forgive(id: string) {
  await forgiveDebt(await getDb(), id);
  // TODO(sync-core): requestSync()
}

export async function reopen(id: string) {
  await reopenDebt(await getDb(), id);
  // TODO(sync-core): requestSync()
}

/** Deletes the debt; its payments stay as ordinary spending unless `removePayments`. */
export async function removeDebt(id: string, removePayments: boolean) {
  await deleteDebt(await getDb(), id, { removePayments });
  // TODO(sync-core): requestSync()
}

/** The "cleared" moment was shown: saved so no other phone shows it again. */
export async function celebrate(id: string) {
  await markCelebrated(await getDb(), id);
  // TODO(sync-core): requestSync()
}
