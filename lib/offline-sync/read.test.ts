// Native only: the reading functions screens use instead of SQL.
import { openTestDiary } from "@/test/diary";

import type { PennyPlanDb } from "./db";
import { createDebt, getDebtView, recordRepayment, repaymentsFor } from "./debts";
import { createEntry, removeEntry } from "./outbox";
import { dayBounds, entriesBefore, entriesBetween, entriesOnDay, getEntry, isWaiting, waitingItems } from "./read";
import { syncOutbox } from "./sync";

let db: PennyPlanDb;
beforeEach(async () => {
  db = await openTestDiary();
});
afterEach(async () => {
  await db.close();
});

const at = (y: number, m: number, d: number, h: number) => new Date(y, m - 1, d, h).toISOString();

describe("reading the diary", () => {
  it("lists one local day, newest first, leaving out deleted entries and business money", async () => {
    const morning = await createEntry(db, { type: "EXPENSE", amountKobo: 100, occurredAt: at(2026, 12, 26, 8) });
    const night = await createEntry(db, { type: "EXPENSE", amountKobo: 200, occurredAt: at(2026, 12, 26, 23) });
    await createEntry(db, { type: "EXPENSE", amountKobo: 300, occurredAt: at(2026, 12, 27, 0) });
    const gone = await createEntry(db, { type: "EXPENSE", amountKobo: 400, occurredAt: at(2026, 12, 26, 9) });
    await removeEntry(db, gone.id);
    const sale = await createEntry(db, { type: "INCOME", amountKobo: 500, occurredAt: at(2026, 12, 26, 10), businessKind: "SALE" });
    expect((await entriesOnDay(db, "2026-12-26")).map((e) => e.id)).toEqual([night.id, morning.id]);
    expect((await entriesOnDay(db, "2026-12-26", "business")).map((e) => e.id)).toEqual([sale.id]);
    expect((await entriesOnDay(db, "2026-12-26", "all")).map((e) => e.id)).toEqual([night.id, sale.id, morning.id]);
  });

  it("stores every moment in one format, so a moment typed with a time zone still lands on the right day", async () => {
    const e = await createEntry(db, { type: "EXPENSE", amountKobo: 100, occurredAt: "2026-12-26T10:00:00+01:00" });
    expect(e.occurredAt).toBe("2026-12-26T09:00:00.000Z");
    await expect(createEntry(db, { type: "EXPENSE", amountKobo: 100, occurredAt: "yesterday" })).rejects.toThrow();
  });

  it("reads a range, older pages, and one entry by id (deleted too)", async () => {
    const a = await createEntry(db, { type: "EXPENSE", amountKobo: 1, occurredAt: at(2026, 12, 1, 9) });
    const b = await createEntry(db, { type: "EXPENSE", amountKobo: 2, occurredAt: at(2026, 12, 15, 9) });
    const c = await createEntry(db, { type: "EXPENSE", amountKobo: 3, occurredAt: at(2026, 12, 31, 9) });
    expect((await entriesBetween(db, dayBounds("2026-12-01").from, dayBounds("2026-12-15").to)).map((e) => e.id)).toEqual([b.id, a.id]);
    expect((await entriesBefore(db, c.occurredAt, 1)).map((e) => e.id)).toEqual([b.id]);
    await removeEntry(db, a.id);
    expect(await getEntry(db, a.id)).toMatchObject({ id: a.id, deleted: true });
    expect(await getEntry(db, "nope")).toBeNull();
  });

  it("shows what is waiting and what was refused, for the 'On this phone' screen", async () => {
    const d = await createDebt(db, { personName: "Tunde", initialKobo: 100 });
    const e = await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    expect(await isWaiting(db, e.id)).toBe(true);
    await syncOutbox(db, async (entries) => ({ status: 200, results: entries.map((x) => ({ id: x.id, status: "rejected" as const, error: { code: "VALIDATION", message: "no" } })) }));
    const items = await waitingItems(db);
    expect(items.map((i) => [i.queue, i.id, i.status, i.errorCode])).toEqual([
      ["debt", d.id, "pending", null],
      ["entry", e.id, "rejected", "VALIDATION"],
    ]);
  });

  it("keeps the refused reason's details for the screen to pick its own words, and copes with none or a damaged copy", async () => {
    const e = await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    const error = { code: "BAD_REQUEST", message: "Validation failed", details: ["categoryId: this is an income category, but the entry is an expense"] };
    await syncOutbox(db, async (entries) => ({ status: 200, results: entries.map((x) => ({ id: x.id, status: "rejected" as const, error })) }));
    expect((await waitingItems(db))[0]).toMatchObject({ id: e.id, status: "rejected", errorCode: "BAD_REQUEST", errorDetails: error.details });
    await db.sql.run(`UPDATE outbox SET error = ?`, ["{not json"]);
    expect((await waitingItems(db))[0]).toMatchObject({ errorCode: null, errorDetails: [] });
  });

  it("gives one debt with its worked-out figures and its repayments", async () => {
    const d = await createDebt(db, { personName: "Tunde", initialKobo: 1_000 });
    const p = await recordRepayment(db, d.id, { amountKobo: 400 });
    expect((await getDebtView(db, d.id))?.figures).toMatchObject({ totalKobo: 1_000, paidKobo: 400, remainingKobo: 600, status: "OPEN" });
    expect((await repaymentsFor(db, d.id)).map((e) => e.id)).toEqual([p.id]);
    expect(await getDebtView(db, "nope")).toBeNull();
  });

  it("never stores what is left or the status of a debt", async () => {
    const cols = (await db.sql.all<{ name: string }>(`PRAGMA table_info(debts)`)).map((c) => c.name);
    expect(cols).not.toContain("remaining_kobo");
    expect(cols).not.toContain("status");
    expect(cols.some((c) => /remain|status|paid/.test(c))).toBe(false);
  });
});
