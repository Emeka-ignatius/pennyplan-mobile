import { entries, outbox, type PennyPlanDb, type ServerEntry } from "./db";
import { fromServer } from "./outbox";

/**
 * Brings the server's entries onto this phone (a new phone, entries added from WhatsApp, or a change made elsewhere). The phone's own
 * unsent work always wins: an entry with anything waiting in the outbox, or edited more recently here, is left alone.
 */
export async function mergeServerEntries(db: PennyPlanDb, serverEntries: ServerEntry[]): Promise<number> {
  let changed = 0;
  await db.transaction(async (tx) => {
    for (const s of serverEntries) {
      if ((await outbox.countFor(tx, s.id)) > 0) continue;
      const local = await entries.get(tx, s.id);
      const incoming = fromServer(s);
      if (local && Date.parse(local.clientUpdatedAt) > Date.parse(incoming.clientUpdatedAt)) continue;
      // The server may change the debt link or the category without a new edit time (it keeps a repayment's category, and clears the
      // link when a debt is deleted), so those count as differences too.
      const sameDebtLink = (local?.debtId ?? null) === (incoming.debtId ?? null) && local?.categoryId === incoming.categoryId;
      // The same goes for the business fields (a person with no business who sends a kind is saved as personal).
      const sameBusiness = (local?.businessKind ?? null) === incoming.businessKind && (local?.businessCategory ?? null) === incoming.businessCategory;
      if (local && local.synced && local.clientUpdatedAt === incoming.clientUpdatedAt && local.deleted === incoming.deleted && sameDebtLink && sameBusiness) continue;
      await entries.put(tx, incoming);
      changed++;
    }
  });
  return changed;
}
