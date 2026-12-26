import type { DebtSyncItem, ServerDebt, ServerEntry, SyncPayload } from "@/lib/offline-sync/db";
import type { FetchChanges } from "@/lib/offline-sync/pull";
import type { DebtSyncResult, SendDebtsFn, SendFn, SyncResult } from "@/lib/offline-sync/sync";

/**
 * A small stand-in for the API's sync endpoints with the rules that matter here (ledger and debts CLAUDE.md): ids are the client's,
 * a repeat of the same id never makes a second row, last write wins by `clientUpdatedAt` ("stale" when the server has newer), and
 * `GET /v1/entries/changes` lists by when a row changed, deletions included. It counts every row it was ever sent.
 */
export class FakeServer {
  readonly entries = new Map<string, ServerEntry>();
  readonly debts = new Map<string, ServerDebt>();
  /** every entry id received, in order, repeats included */
  readonly received: string[] = [];
  private clock = Date.parse("2026-12-01T00:00:00.000Z");
  online = true;

  private tick() {
    this.clock += 1000;
    return new Date(this.clock).toISOString();
  }

  sendEntries: SendFn = async (payloads: SyncPayload[]) => {
    if (!this.online) throw new TypeError("Network request failed");
    const results: SyncResult[] = payloads.map((p) => {
      this.received.push(p.id);
      const had = this.entries.get(p.id);
      if (had && Date.parse(had.clientUpdatedAt) > Date.parse(p.clientUpdatedAt ?? "")) return { id: p.id, status: "stale", entry: had };
      if (had && had.clientUpdatedAt === new Date(p.clientUpdatedAt ?? "").toISOString() && (had.deletedAt !== null) === p.deleted) return { id: p.id, status: "unchanged", entry: had };
      const at = this.tick();
      const entry = {
        id: p.id,
        type: p.type,
        amountKobo: p.amountKobo,
        currency: "NGN",
        categoryId: p.categoryId ?? null,
        accountId: p.accountId ?? null,
        occurredAt: p.occurredAt,
        note: p.note ?? null,
        counterparty: p.counterparty ?? null,
        source: p.source,
        confidence: p.confidence ?? null,
        debtId: p.debtId ?? null,
        businessKind: p.businessKind ?? null,
        businessCategory: p.businessCategory ?? null,
        createdAt: had?.createdAt ?? at,
        updatedAt: at,
        clientUpdatedAt: new Date(p.clientUpdatedAt ?? at).toISOString(),
        deletedAt: p.deleted ? at : null,
      } as ServerEntry;
      this.entries.set(p.id, entry);
      return { id: p.id, status: had ? "updated" : "created", entry };
    });
    return { status: 200, results };
  };

  sendDebts: SendDebtsFn = async (items: DebtSyncItem[]) => {
    if (!this.online) throw new TypeError("Network request failed");
    const results: DebtSyncResult[] = items.map((i) => {
      if (i.kind === "debt") {
        const had = this.debts.get(i.id);
        this.debts.set(i.id, {
          ...(had ?? { increases: [], totalKobo: 0, paidKobo: 0, remainingKobo: 0, overpaidKobo: 0, status: "OPEN", clearedAt: null, createdAt: this.tick() }),
          id: i.id,
          direction: i.direction,
          personName: i.personName,
          initialKobo: i.initialKobo,
          dueOn: i.dueOn ?? null,
          note: i.note ?? null,
          forgivenAt: i.forgivenAt ?? null,
          celebratedAt: i.celebratedAt ?? null,
          clientUpdatedAt: i.clientUpdatedAt,
          deletedAt: i.deleted ? this.tick() : null,
        } as ServerDebt);
        return { id: i.id, kind: "debt", status: had ? "updated" : "created" };
      }
      const debt = this.debts.get(i.debtId);
      if (debt) debt.increases = [...debt.increases.filter((x) => x.id !== i.id), { id: i.id, debtId: i.debtId, amountKobo: i.amountKobo, addedOn: i.addedOn, note: i.note ?? null, clientUpdatedAt: i.clientUpdatedAt, deletedAt: i.deleted ? this.tick() : null }];
      return { id: i.id, kind: "increase", status: "created" };
    });
    return { status: 200, results };
  };

  /** GET /v1/entries/changes: changed at or after `since`, oldest change first, pages of `limit`. */
  fetchChanges: FetchChanges = async ({ since, cursor, limit }) => {
    if (!this.online) throw new TypeError("Network request failed");
    const all = [...this.entries.values()].filter((e) => !since || e.updatedAt >= since).sort((a, b) => a.updatedAt.localeCompare(b.updatedAt) || a.id.localeCompare(b.id));
    const start = cursor ? Number(cursor) : 0;
    const items = all.slice(start, start + limit);
    return { items, nextCursor: start + limit < all.length ? String(start + limit) : null };
  };

  fetchDebts = async (): Promise<ServerDebt[]> => {
    if (!this.online) throw new TypeError("Network request failed");
    return [...this.debts.values()].filter((d) => d.deletedAt === null).map((d) => ({ ...d, increases: d.increases.filter((i) => i.deletedAt === null) }));
  };

  get deps() {
    return { sendEntries: this.sendEntries, sendDebts: this.sendDebts, fetchChanges: this.fetchChanges, fetchDebts: this.fetchDebts };
  }

  /** how many times each id was received */
  timesReceived(id: string) {
    return this.received.filter((x) => x === id).length;
  }
}
