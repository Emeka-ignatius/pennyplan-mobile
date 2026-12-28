// Native only. The last guard: whatever screen or path asks, the diary never holds an expense with an income category (or the
// other way round). The server refuses such an entry ("this is an income category, but the entry is an expense"), and on the
// owner's phone (16 Dec 2026) one sat refused with no way to fix it. A category the phone does not know is kept as it is.
import { openTestDiary, peek } from "@/test/diary";

import type { PennyPlanDb } from "./db";
import { saveLookups } from "./lookups";
import { createEntry, editEntry } from "./outbox";
import { bindOwner } from "./owner";
import { syncOutbox } from "./sync";

let db: PennyPlanDb;
beforeEach(async () => {
  db = await openTestDiary();
  await bindOwner(db, "user-ada");
  await saveLookups(db, "user-ada", {
    categories: [
      { id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null },
      { id: "cat_gifts_received", name: "Gifts received", kind: "INCOME", parentId: null },
    ],
  });
});
afterEach(async () => {
  await db.close();
});

describe("a category never sits on the other kind of entry", () => {
  it("a new expense with an income category is kept, with no category (what the server would refuse never reaches the queue)", async () => {
    const e = await createEntry(db, { type: "EXPENSE", amountKobo: 3_000_000, categoryId: "cat_gifts_received", note: "From Opay", source: "ALERT" });
    expect(e.categoryId).toBeNull();
    expect(await peek.entry(db, e.id)).toMatchObject({ type: "EXPENSE", amountKobo: 3_000_000, categoryId: null, note: "From Opay" });
    expect((await peek.outbox(db))[0].payload.categoryId).toBeNull();
  });

  it("a matching pair, and a category the phone doesn't know, are kept as they are", async () => {
    expect((await createEntry(db, { type: "INCOME", amountKobo: 100, categoryId: "cat_gifts_received" })).categoryId).toBe("cat_gifts_received");
    expect((await createEntry(db, { type: "EXPENSE", amountKobo: 100, categoryId: "cat_food" })).categoryId).toBe("cat_food");
    expect((await createEntry(db, { type: "EXPENSE", amountKobo: 100, categoryId: "cat_new_one" })).categoryId).toBe("cat_new_one");
  });

  it("an edit to the other kind drops a category that no longer fits; an edit that keeps the kind keeps it", async () => {
    const e = await createEntry(db, { type: "EXPENSE", amountKobo: 100, categoryId: "cat_food" });
    expect((await editEntry(db, e.id, { amountKobo: 200 })).categoryId).toBe("cat_food");
    expect((await editEntry(db, e.id, { type: "INCOME" })).categoryId).toBeNull();
    expect((await editEntry(db, e.id, { categoryId: "cat_food" })).categoryId).toBeNull(); // still money in
    expect((await editEntry(db, e.id, { categoryId: "cat_gifts_received" })).categoryId).toBe("cat_gifts_received");
  });

  it("before the phone has the categories list, nothing is dropped (the server is the last word)", async () => {
    const fresh = await openTestDiary();
    try {
      expect((await createEntry(fresh, { type: "EXPENSE", amountKobo: 100, categoryId: "cat_gifts_received" })).categoryId).toBe("cat_gifts_received");
    } finally {
      await fresh.close();
    }
  });
});

describe("fixing the refused entry from the owner's phone", () => {
  it("switching it to money received re-queues it, the refused copy goes, and it leaves once the server takes it", async () => {
    // The pair as it was saved before the guard (written straight in, as the old phone did).
    const e = await createEntry(db, { type: "INCOME", amountKobo: 3_000_000, categoryId: "cat_gifts_received", note: "From Opay", source: "ALERT" });
    await peek.putEntry(db, { ...e, type: "EXPENSE" });
    await peek.clearOutbox(db);
    await db.sql.run(`INSERT INTO outbox (entry_id, payload, created_at, status, attempts, format) VALUES (?, ?, ?, 'pending', 0, 1)`, [
      e.id,
      JSON.stringify({ ...e, type: "EXPENSE", debtId: null, businessKind: null, businessCategory: null }),
      new Date().toISOString(),
    ]);
    const refuse = { code: "BAD_REQUEST", message: "Validation failed", details: ["categoryId: this is an income category, but the entry is an expense"] };
    await syncOutbox(db, async (batch) => ({ status: 200, results: batch.map((x) => ({ id: x.id, status: "rejected" as const, error: refuse })) }));
    expect((await peek.outbox(db)).map((o) => o.status)).toEqual(["rejected"]);

    const fixed = await editEntry(db, e.id, { type: "INCOME" });
    expect(fixed).toMatchObject({ type: "INCOME", categoryId: "cat_gifts_received", synced: false });
    const queued = await peek.outbox(db);
    expect(queued.map((o) => [o.status, o.payload.type, o.payload.categoryId])).toEqual([["pending", "INCOME", "cat_gifts_received"]]);

    const sent: unknown[] = [];
    await syncOutbox(db, async (batch) => {
      sent.push(...batch);
      return { status: 200, results: batch.map((x) => ({ id: x.id, status: "created" as const })) };
    });
    expect(sent).toHaveLength(1);
    expect(await peek.outboxCount(db)).toBe(0);
    expect(await peek.entry(db, e.id)).toMatchObject({ type: "INCOME", synced: true });
  });
});
