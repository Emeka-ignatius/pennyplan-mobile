import { debtOutbox, debts, increases, type LocalDebt, type LocalIncrease, type PennyPlanDb, type ServerDebt, type ServerDebtRow, type ServerIncrease } from "./db";

/**
 * The part of debts that the SYNC needs: turning the server's copy into the phone's shape, and bringing the server's debts onto this
 * phone. Kept apart from `debts.ts` (the operations the debt screens use), as on the web.
 */
export const debtFromServer = (s: ServerDebtRow): LocalDebt => ({
  id: s.id,
  direction: s.direction as LocalDebt["direction"],
  personName: s.personName,
  initialKobo: s.initialKobo,
  dueOn: s.dueOn,
  note: s.note,
  forgivenAt: s.forgivenAt ? new Date(s.forgivenAt).toISOString() : null,
  celebratedAt: s.celebratedAt ? new Date(s.celebratedAt).toISOString() : null,
  clientUpdatedAt: new Date(s.clientUpdatedAt).toISOString(),
  deleted: s.deletedAt !== null,
  synced: true,
});

export const increaseFromServer = (s: ServerIncrease): LocalIncrease => ({
  id: s.id,
  debtId: s.debtId,
  amountKobo: s.amountKobo,
  addedOn: s.addedOn,
  note: s.note,
  clientUpdatedAt: new Date(s.clientUpdatedAt).toISOString(),
  deleted: s.deletedAt !== null,
  synced: true,
});

/** Which debts and increases were already safely on the server BEFORE a list was asked for (see `mergeServerDebts`). */
export interface SyncedSnapshot {
  debts: Set<string>;
  increases: Set<string>;
}

export async function snapshotSynced(db: PennyPlanDb): Promise<SyncedSnapshot> {
  const [d, i] = await Promise.all([
    db.sql.all<{ id: string }>(`SELECT id FROM debts WHERE synced = 1`),
    db.sql.all<{ id: string }>(`SELECT id FROM debt_increases WHERE synced = 1`),
  ]);
  return { debts: new Set(d.map((r) => r.id)), increases: new Set(i.map((r) => r.id)) };
}

const sameDebt = (a: LocalDebt, b: LocalDebt) =>
  a.direction === b.direction && a.personName === b.personName && a.initialKobo === b.initialKobo && a.dueOn === b.dueOn && a.note === b.note && a.forgivenAt === b.forgivenAt && a.celebratedAt === b.celebratedAt && a.deleted === b.deleted;
const sameIncrease = (a: LocalIncrease, b: LocalIncrease) => a.amountKobo === b.amountKobo && a.addedOn === b.addedOn && a.note === b.note && a.deleted === b.deleted;

/**
 * Brings the server's debts onto this phone (a new phone, or a change made on another one). The phone's own unsent work always wins:
 * anything waiting in the debt outbox, or edited more recently here, is left alone.
 *
 * A debt that this phone holds as safely sent but the server no longer lists was deleted on another phone. That is only believed for
 * what was already sent BEFORE the list was asked for (`before`): something sent while the list was on its way is not in that list yet.
 */
export async function mergeServerDebts(db: PennyPlanDb, server: ServerDebt[], before: SyncedSnapshot): Promise<number> {
  let changed = 0;
  await db.transaction(async (tx) => {
    const waiting = await debtOutbox.waitingIds(tx);
    const seenDebts = new Set<string>();
    const seenIncreases = new Set<string>();

    for (const s of server) {
      seenDebts.add(s.id);
      const incoming = debtFromServer(s);
      const local = await debts.get(tx, s.id);
      const newerHere = local && Date.parse(local.clientUpdatedAt) > Date.parse(incoming.clientUpdatedAt);
      if (!waiting.has(s.id) && !newerHere && !(local && local.synced && local.clientUpdatedAt === incoming.clientUpdatedAt && sameDebt(local, incoming))) {
        await debts.put(tx, incoming);
        changed++;
      }
      for (const inc of s.increases) {
        seenIncreases.add(inc.id);
        const next = increaseFromServer(inc);
        const had = await increases.get(tx, inc.id);
        const hereNewer = had && Date.parse(had.clientUpdatedAt) > Date.parse(next.clientUpdatedAt);
        if (!waiting.has(inc.id) && !hereNewer && !(had && had.synced && had.clientUpdatedAt === next.clientUpdatedAt && sameIncrease(had, next))) {
          await increases.put(tx, next);
          changed++;
        }
      }
    }

    for (const d of await debts.where(tx, `WHERE deleted = 0 AND synced = 1`)) {
      if (before.debts.has(d.id) && !waiting.has(d.id) && !seenDebts.has(d.id)) {
        await debts.put(tx, { ...d, deleted: true });
        changed++;
      }
    }
    for (const i of await increases.where(tx, `WHERE deleted = 0 AND synced = 1`)) {
      if (before.increases.has(i.id) && !waiting.has(i.id) && !seenIncreases.has(i.id)) {
        await increases.put(tx, { ...i, deleted: true });
        changed++;
      }
    }
  });
  return changed;
}
