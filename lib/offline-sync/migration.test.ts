// Native twin of the web's lib/offline-sync/migration.test.ts. The web proves Dexie versions 1 -> 3 carry every row; the phone starts
// at version 1, so this proves the migration framework the same way: a real version-1 file with unsent and refused items, upgraded by
// a step that REBUILDS the outbox table (the hardest kind), keeps every row, every setting, and still sends exactly what was written.
import { createHash } from "node:crypto";

import { createTestDriver, openTestDiary, peek } from "@/test/diary";

import { PennyPlanDb } from "./db";
import { createDebt, listDebts, recordRepayment } from "./debts";
import { createEntry, hasUnsynced, outboxCounts, recentEntries } from "./outbox";
import { CURRENT_VERSION, DiaryTooNewError, migrate, MIGRATIONS, schemaVersion, type Migration } from "./schema";
import { SqlDb } from "./sql";
import { syncOutbox, type SendFn, type SyncResult } from "./sync";

const now = () => new Date().toISOString();
// Rows exactly as version 1 stores them, written with plain SQL (not the module), so the upgrade is tested against the real old shape.
const oldEntry = (id: string, synced: boolean, over: Record<string, unknown> = {}) => ({
  id,
  type: "EXPENSE",
  amount_kobo: 150_000,
  category_id: "cat_food",
  account_id: null,
  occurred_at: now(),
  note: "rice",
  counterparty: null,
  source: "MANUAL",
  confidence: null,
  debt_id: null,
  business_kind: null,
  business_category: null,
  client_updated_at: now(),
  deleted: 0,
  synced: synced ? 1 : 0,
  ...over,
});
// A payload queued before Business mode existed on the web: no business fields at all. It must be sent exactly as written.
const oldPayload = (id: string) => ({ id, type: "EXPENSE", amountKobo: 150_000, occurredAt: now(), categoryId: "cat_food", accountId: null, note: "rice", counterparty: null, source: "MANUAL", confidence: null, clientUpdatedAt: now(), deleted: false });

async function insert(sql: SqlDb, table: string, row: Record<string, unknown>) {
  const cols = Object.keys(row);
  await sql.run(`INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, cols.map((c) => row[c] as string | number | null));
}

/** A phone on version 1 with sent, unsent and refused entries, a debt with its queue, and saved settings. */
async function versionOnePhone(driver = createTestDriver(), name = "pennyplan") {
  const sql = new SqlDb(await driver.open(name));
  await migrate(sql, [MIGRATIONS[0]]);
  await insert(sql, "entries", oldEntry("sent-1", true));
  await insert(sql, "entries", oldEntry("unsent-1", false));
  await insert(sql, "entries", oldEntry("unsent-2", false));
  await insert(sql, "entries", oldEntry("repay-1", false, { debt_id: "debt-1", category_id: "cat_debt_repayment" }));
  await insert(sql, "outbox", { entry_id: "unsent-1", payload: JSON.stringify(oldPayload("unsent-1")), created_at: now(), status: "pending", attempts: 0 });
  await insert(sql, "outbox", { entry_id: "unsent-2", payload: JSON.stringify(oldPayload("unsent-2")), created_at: now(), status: "rejected", attempts: 2, error: JSON.stringify({ code: "BAD_REQUEST", message: "no" }) });
  await insert(sql, "outbox", { entry_id: "repay-1", payload: JSON.stringify({ ...oldPayload("repay-1"), debtId: "debt-1", categoryId: "cat_debt_repayment" }), created_at: now(), status: "pending", attempts: 0 });
  await insert(sql, "debts", { id: "debt-1", direction: "I_OWE", person_name: "Tunde", initial_kobo: 5_000_000, due_on: null, note: null, forgiven_at: null, celebrated_at: null, client_updated_at: now(), deleted: 0, synced: 0 });
  await insert(sql, "debt_increases", { id: "inc-1", debt_id: "debt-1", amount_kobo: 100_000, added_on: "2026-12-01", note: null, client_updated_at: now(), deleted: 0, synced: 1 });
  await insert(sql, "debt_outbox", { item_id: "debt-1", payload: JSON.stringify({ kind: "debt", id: "debt-1" }), created_at: now(), status: "pending", attempts: 0 });
  await insert(sql, "meta", { key: "ownerId", value: "user-1" });
  await insert(sql, "meta", { key: "profileName", value: "Ada" });
  await sql.close();
  return { driver, name };
}

/** A future step of the hardest kind: the outbox table is rebuilt (new column), and entries gains a column. Every row must come across. */
const VERSION_TWO: Migration = {
  version: 2,
  sql: `
CREATE TABLE outbox_v2 (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'rejected')),
  attempts INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  format INTEGER NOT NULL DEFAULT 1,
  next_try_at TEXT
);
INSERT INTO outbox_v2 (seq, entry_id, payload, created_at, status, attempts, error, format) SELECT seq, entry_id, payload, created_at, status, attempts, error, format FROM outbox;
DROP TABLE outbox;
ALTER TABLE outbox_v2 RENAME TO outbox;
CREATE INDEX outbox_entry_id ON outbox (entry_id);
CREATE INDEX outbox_status ON outbox (status, seq);
ALTER TABLE entries ADD COLUMN receipt_id TEXT
`,
};
const UP_TO_TWO = [...MIGRATIONS, VERSION_TWO];

const acceptAll: SendFn = async (entries) => ({ status: 200, results: entries.map((e) => ({ id: e.id, status: "created" })) as SyncResult[] });
const acceptDebts = async (items: { id: string; kind: string }[]) => ({ status: 200, results: items.map((i) => ({ id: i.id, kind: i.kind, status: "created" })) as never });

describe("upgrading a phone that already holds entries (version 1 to a rebuilding version 2)", () => {
  it("carries every entry, every unsent change and every saved setting forward untouched", async () => {
    const { driver, name } = await versionOnePhone();
    const db = await PennyPlanDb.open(driver, name, UP_TO_TWO);
    expect(await schemaVersion(db.sql)).toBe(2);
    expect((await recentEntries(db, 50, "all")).map((e) => e.id).sort()).toEqual(["repay-1", "sent-1", "unsent-1", "unsent-2"]);
    expect(await peek.entry(db, "unsent-1")).toMatchObject({ amountKobo: 150_000, note: "rice", synced: false });
    expect((await peek.outbox(db)).map((o) => [o.entryId, o.status, o.attempts])).toEqual([
      ["unsent-1", "pending", 0],
      ["unsent-2", "rejected", 2],
      ["repay-1", "pending", 0],
    ]);
    expect((await peek.outbox(db)).find((o) => o.status === "rejected")?.error).toMatchObject({ code: "BAD_REQUEST" });
    expect(await peek.meta(db, "ownerId")).toBe("user-1");
    expect(await peek.meta(db, "profileName")).toBe("Ada");
    expect(await peek.debtCount(db)).toBe(1);
    expect(await peek.increaseCount(db)).toBe(1);
    expect(await peek.debtOutboxCount(db)).toBe(1);
    expect(await hasUnsynced(db)).toBe(true);
    expect(await outboxCounts(db)).toEqual({ pending: 3, rejected: 1 });
    await db.close();
  });

  it("keeps the outbox order and its numbering, so a new change still goes after the old ones", async () => {
    const { driver, name } = await versionOnePhone();
    const db = await PennyPlanDb.open(driver, name, UP_TO_TWO);
    const fresh = await createEntry(db, { type: "EXPENSE", amountKobo: 100 });
    const queue = await peek.outbox(db);
    expect(queue.map((o) => o.entryId)).toEqual(["unsent-1", "unsent-2", "repay-1", fresh.id]);
    expect(queue.at(-1)!.seq).toBeGreaterThan(queue[2].seq!);
    await db.close();
  });

  it("still sends the old unsent entries after the upgrade, exactly as they were written, debts first, and the refused one stays", async () => {
    const { driver, name } = await versionOnePhone();
    const db = await PennyPlanDb.open(driver, name, UP_TO_TWO);
    const d = await createDebt(db, { personName: "Ada", initialKobo: 5_000_000 });
    const paid = await recordRepayment(db, d.id, { amountKobo: 2_000_000 });
    const stored = (await peek.outbox(db)).find((o) => o.entryId === "unsent-1")!.payload;
    const heard: string[] = [];
    const seen: Record<string, unknown>[] = [];
    const outcome = await syncOutbox(
      db,
      async (entries) => {
        heard.push(...entries.map((e) => `entry:${e.id}`));
        seen.push(...(entries as unknown as Record<string, unknown>[]));
        return acceptAll(entries);
      },
      async (items) => {
        heard.push(...items.map((i) => `${i.kind}:${i.id}`));
        return acceptDebts(items);
      },
    );
    expect(outcome).toEqual({ state: "synced", sent: 5, rejected: 0 }); // two debts, two old entries, the new repayment
    expect(heard).toEqual(["debt:debt-1", `debt:${d.id}`, "entry:unsent-1", "entry:repay-1", `entry:${paid.id}`]);
    // (queued before business fields existed, so sent exactly as written: absent, which the API reads as personal)
    const old = seen.find((p) => p.id === "unsent-1")!;
    expect(old).toEqual(stored);
    expect("businessKind" in old).toBe(false);
    expect(seen.find((p) => p.id === paid.id)).toMatchObject({ businessKind: null, businessCategory: null, debtId: d.id });
    expect(await outboxCounts(db)).toEqual({ pending: 0, rejected: 1 }); // the refused old entry is still there for the person to fix
    expect((await listDebts(db)).find((v) => v.debt.id === d.id)!.figures).toMatchObject({ paidKobo: 2_000_000, remainingKobo: 3_000_000 });
    await db.close();
  });

  it("opening the upgraded phone a second time changes nothing", async () => {
    const { driver, name } = await versionOnePhone();
    const first = await PennyPlanDb.open(driver, name, UP_TO_TWO);
    const before = [await recentEntries(first, 50, "all"), await peek.outbox(first)];
    await first.close();
    const second = await PennyPlanDb.open(driver, name, UP_TO_TWO);
    expect([await recentEntries(second, 50, "all"), await peek.outbox(second)]).toEqual(before);
    await second.close();
  });

  it("an upgrade that is interrupted part way leaves the phone exactly on version 1, and simply runs again next time", async () => {
    const { driver, name } = await versionOnePhone();
    driver.failNext(/^DROP TABLE outbox$/); // the app dies in the middle of the step
    await expect(PennyPlanDb.open(driver, name, UP_TO_TWO)).rejects.toThrow("injected failure");
    const still = await PennyPlanDb.open(driver, name); // the app as it was: version 1 opens untouched
    expect(await schemaVersion(still.sql)).toBe(1);
    expect(await outboxCounts(still)).toEqual({ pending: 3, rejected: 1 });
    await still.close();
    const upgraded = await PennyPlanDb.open(driver, name, UP_TO_TWO);
    expect(await schemaVersion(upgraded.sql)).toBe(2);
    expect(await outboxCounts(upgraded)).toEqual({ pending: 3, rejected: 1 });
    await upgraded.close();
  });

  it("a diary written by a newer app is left untouched, never wiped or guessed at", async () => {
    const { driver, name } = await versionOnePhone();
    const newer = await PennyPlanDb.open(driver, name, UP_TO_TWO);
    await newer.close();
    await expect(PennyPlanDb.open(driver, name)).rejects.toBeInstanceOf(DiaryTooNewError);
    const again = await PennyPlanDb.open(driver, name, UP_TO_TWO);
    expect(await outboxCounts(again)).toEqual({ pending: 3, rejected: 1 });
    await again.close();
  });
});

describe("the current version (1)", () => {
  it("opens a version-1 phone as it is, with every row, and old rows with no business fields read as personal and not linked", async () => {
    const { driver, name } = await versionOnePhone();
    const db = await PennyPlanDb.open(driver, name);
    expect(CURRENT_VERSION).toBe(1);
    expect(await schemaVersion(db.sql)).toBe(1);
    expect(await outboxCounts(db)).toEqual({ pending: 3, rejected: 1 });
    expect((await recentEntries(db)).map((e) => e.id).sort()).toEqual(["repay-1", "sent-1", "unsent-1", "unsent-2"]); // personal
    expect(await recentEntries(db, 50, "business")).toEqual([]);
    expect((await peek.entry(db, "sent-1"))?.debtId).toBeNull();
    await db.close();
  });

  it("indexes entries by day, debt and business kind, and the queues by status", async () => {
    const db = await openTestDiary();
    const names = (await db.sql.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%'`)).map((r) => r.name).sort();
    expect(names).toEqual(["debt_increases_debt_id", "debt_outbox_item_id", "debt_outbox_status", "entries_business_kind", "entries_debt_id", "entries_occurred_at", "outbox_entry_id", "outbox_status"]);
    await db.close();
  });

  it("a business entry made on a version-1 phone keeps its kind", async () => {
    const { driver, name } = await versionOnePhone();
    const db = await PennyPlanDb.open(driver, name);
    const sale = await createEntry(db, { type: "INCOME", amountKobo: 800_000, businessKind: "SALE" });
    const seen: Record<string, unknown>[] = [];
    await syncOutbox(db, async (entries) => {
      seen.push(...(entries as unknown as Record<string, unknown>[]));
      return acceptAll(entries);
    });
    expect(seen.find((p) => p.id === sale.id)).toMatchObject({ businessKind: "SALE", businessCategory: null, categoryId: null, debtId: null });
    await db.close();
  });

  it("version 1 is pinned: a shipped step is never edited in place (add a new step instead)", () => {
    const text = MIGRATIONS[0].sql.replace(/\r\n/g, "\n");
    expect(createHash("sha256").update(text).digest("hex")).toBe(VERSION_ONE_SHA256);
  });
});

const VERSION_ONE_SHA256 = "cfe72ee3c3014cdb49197d582d9ed2afc1ae1a33d9595b69ba96ddda3f9ab819";
