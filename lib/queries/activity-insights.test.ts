// The Activity and Insights reads: the list comes from the phone's diary (never the API), names and numbers from the API.
import { createEntry } from "@/lib/offline-sync/outbox";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { keys } from "@/lib/query/keys";
import { openTestDiary, peek } from "@/test/diary";

let mockDb: PennyPlanDb;
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: () => Promise.resolve(mockDb) }));
const mockRequestSync = jest.fn(async () => undefined);
jest.mock("@/lib/auth/phone", () => ({ requestSync: () => mockRequestSync() }));

// eslint-disable-next-line import/first
import { accountsQuery, activityEntriesQuery, categoriesQuery, deleteEntry, saveEntryChange, undoDelete } from "./activity";
// eslint-disable-next-line import/first
import { summaryQuery, weeklyDigestQuery } from "./insights";

const realFetch = globalThis.fetch;
let seen: string[] = [];
const respond = (body: unknown) => {
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    seen.push(url.pathname + url.search);
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
};

beforeEach(async () => {
  seen = [];
  mockDb = await openTestDiary();
});
afterEach(async () => {
  globalThis.fetch = realFetch;
  await mockDb.close();
});

describe("the Activity list", () => {
  it("is read from the phone, personal only, newest first, with no network call", async () => {
    globalThis.fetch = (() => {
      throw new Error("the list must never call the API");
    }) as typeof fetch;
    await createEntry(mockDb, { type: "EXPENSE", amountKobo: 100, note: "older", occurredAt: new Date(Date.now() - 60_000).toISOString() });
    await createEntry(mockDb, { type: "EXPENSE", amountKobo: 200, note: "newer" });
    await createEntry(mockDb, { type: "INCOME", amountKobo: 300, note: "sale", businessKind: "SALE" });
    const q = activityEntriesQuery("personal", 10);
    expect(q.queryKey).toEqual(["derived", "activity", "entries", "personal", 10]);
    expect(q.networkMode).toBe("always");
    expect((await q.queryFn()).map((e) => e.note)).toEqual(["newer", "older"]);
  });

  it("sits under 'derived', so one refresh after a sync re-reads it", () => {
    expect(keys.activityEntries("personal", 1).slice(0, 1)).toEqual(keys.derived);
    expect(keys.activityEntry("x").slice(0, 1)).toEqual(keys.derived);
  });

  it("edit, delete and Undo each queue a change in the outbox and ask for a send once", async () => {
    const e = await createEntry(mockDb, { type: "EXPENSE", amountKobo: 30_000, note: "bus" });
    await peek.clearOutbox(mockDb);
    mockRequestSync.mockClear();
    await saveEntryChange(e.id, { amountKobo: 40_000 });
    expect(mockRequestSync).toHaveBeenCalledTimes(1); // each write asks the sync for a send, after it is in the outbox
    await deleteEntry(e.id);
    expect(mockRequestSync).toHaveBeenCalledTimes(2);
    await undoDelete(e.id);
    expect(mockRequestSync).toHaveBeenCalledTimes(3);
    expect((await peek.outbox(mockDb)).map((i) => [i.payload.amountKobo, i.payload.deleted])).toEqual([
      [40_000, false],
      [40_000, true],
      [40_000, false],
    ]);
  });
});

describe("names and numbers from the API", () => {
  // The names are views of the ONE query per endpoint (lib/queries/lookups.ts); the views are tested in query-shapes.test.tsx.
  it("categories: the API's rows as sent, under the one categories key", async () => {
    const rows = [{ id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null, icon: "x", isDefault: true, sortOrder: 1 }];
    respond(rows);
    expect(categoriesQuery.queryKey).toEqual(keys.categories);
    expect(await categoriesQuery.queryFn()).toEqual(rows);
    expect(seen).toEqual(["/v1/categories"]);
  });

  it("channels: the API's rows as sent, archived ones too (still named on old entries, never offered)", async () => {
    const rows = [
      { id: "a", name: "OPay", type: "WALLET", openingBalanceKobo: null, archivedAt: null, createdAt: "" },
      { id: "b", name: "Old bank", type: "BANK", openingBalanceKobo: null, archivedAt: "2026-01-01T00:00:00.000Z", createdAt: "" },
    ];
    respond(rows);
    expect(accountsQuery.queryKey).toEqual(keys.accounts);
    expect(await accountsQuery.queryFn()).toEqual(rows);
  });

  it("the summary asks for the period, under the derived key the web uses", async () => {
    respond({ period: "month" });
    const q = summaryQuery("month");
    expect(q.queryKey).toEqual(["derived", "summary", "month"]);
    await q.queryFn();
    expect(seen).toEqual(["/v1/insights/summary?period=month"]);
  });

  it("the weekly digest is under derived too", () => {
    expect(weeklyDigestQuery.queryKey).toEqual(["derived", "weekly-digest"]);
  });

  it("no signal is an offline problem the screen shows calmly", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
    await expect(summaryQuery("week").queryFn()).rejects.toMatchObject({ offline: true });
  });
});
