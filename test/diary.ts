import { debtOutbox, debts, entries, increases, outbox, PennyPlanDb, type LocalDebt, type LocalEntry } from "@/lib/offline-sync/db";

import { createTestDriver, type TestDriver } from "./sqlite-driver";

/** A fresh diary on its own temporary SQLite file (the real engine). */
export async function openTestDiary(driver: TestDriver = createTestDriver(), name?: string): Promise<PennyPlanDb> {
  return PennyPlanDb.open(driver, name);
}

/** An app restart: close the file and open it again. */
export async function restart(db: PennyPlanDb): Promise<PennyPlanDb> {
  await db.close();
  return PennyPlanDb.open(db.driver, db.name);
}

/**
 * Peeking into the tables the way the web tests use Dexie's `db.entries.get(...)`, `db.outbox.toArray()` and so on. Tests only:
 * app code goes through the module's functions.
 */
export const peek = {
  entry: (db: PennyPlanDb, id: string) => entries.get(db.sql, id),
  entryCount: (db: PennyPlanDb) => entries.count(db.sql),
  putEntry: (db: PennyPlanDb, e: LocalEntry) => entries.put(db.sql, e),
  outbox: (db: PennyPlanDb) => outbox.all(db.sql),
  outboxCount: (db: PennyPlanDb) => outbox.count(db.sql),
  clearOutbox: (db: PennyPlanDb) => db.sql.run(`DELETE FROM outbox`),
  debt: (db: PennyPlanDb, id: string) => debts.get(db.sql, id),
  debtCount: (db: PennyPlanDb) => db.sql.first<{ n: number }>(`SELECT COUNT(*) AS n FROM debts`).then((r) => r?.n ?? 0),
  addDebt: (db: PennyPlanDb, d: LocalDebt) => debts.add(db.sql, d),
  setDebtSynced: (db: PennyPlanDb, id: string) => debts.setSynced(db.sql, id),
  increase: (db: PennyPlanDb, id: string) => increases.get(db.sql, id),
  increaseCount: (db: PennyPlanDb) => db.sql.first<{ n: number }>(`SELECT COUNT(*) AS n FROM debt_increases`).then((r) => r?.n ?? 0),
  debtOutbox: (db: PennyPlanDb) => debtOutbox.all(db.sql),
  debtOutboxCount: (db: PennyPlanDb) => debtOutbox.count(db.sql),
  debtOutboxFor: (db: PennyPlanDb, itemId: string) => debtOutbox.countFor(db.sql, itemId),
  clearDebtOutbox: (db: PennyPlanDb) => db.sql.run(`DELETE FROM debt_outbox`),
  rejectDebtItem: (db: PennyPlanDb, seq: number, error = { code: "BAD_REQUEST", message: "no" }) => debtOutbox.markRejected(db.sql, seq, error, 0),
  meta: (db: PennyPlanDb, key: string) => db.sql.first<{ value: string }>(`SELECT value FROM meta WHERE key = ?`, [key]).then((r) => r?.value),
  putMeta: (db: PennyPlanDb, key: string, value: string) => db.sql.run(`INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`, [key, value]),
};

export { createTestDriver };
export type { TestDriver };
