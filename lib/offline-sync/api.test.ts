// Twin of the web's offline-sync/api.ts contract: every answer becomes a status the engine understands; no connection THROWS.
import { openTestDiary } from "@/test/diary";

import { fetchBusiness, fetchDebts, fetchEntryChanges, sendDebts, sendEntries } from "./api";
import { createEntry, outboxCounts } from "./outbox";
import { syncOutbox } from "./sync";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
let original: typeof fetch;
const seen: Request[] = [];
const stub = (respond: (request: Request) => Promise<Response>) => {
  globalThis.fetch = (async (request: Request) => {
    seen.push(request);
    return respond(request);
  }) as typeof fetch;
};
beforeEach(() => {
  original = globalThis.fetch;
  seen.length = 0;
});
afterEach(() => {
  globalThis.fetch = original;
});

const payload = { id: "e1", type: "EXPENSE" as const, amountKobo: 100, occurredAt: "2026-12-26T09:00:00.000Z", source: "MANUAL" as const, deleted: false, businessKind: null, businessCategory: null };

describe("the outbox's doors to the API", () => {
  it("sends entries to POST /v1/entries/sync through the shared client (with the app's header) and returns the results", async () => {
    stub(async () => json(200, { results: [{ id: "e1", status: "created" }] }));
    expect(await sendEntries([payload])).toEqual({ status: 200, results: [{ id: "e1", status: "created" }] });
    expect(new URL(seen[0].url).pathname).toBe("/v1/entries/sync");
    expect(seen[0].method).toBe("POST");
    expect(seen[0].headers.get("x-signup-source")).toBe("android-app");
    expect(await seen[0].json()).toEqual({ entries: [payload] });
  });

  it("turns an answer that is not 200 into its status and error, for the engine to decide", async () => {
    stub(async () => json(401, { code: "SESSION_EXPIRED", message: "x" }));
    expect(await sendEntries([payload])).toMatchObject({ status: 401, error: { code: "SESSION_EXPIRED" } });
    stub(async () => json(503, {}));
    expect(await sendDebts([])).toMatchObject({ status: 503 });
  });

  it("throws when the request never reaches the server, which the engine reads as offline", async () => {
    stub(async () => {
      throw new TypeError("Network request failed");
    });
    await expect(sendEntries([payload])).rejects.toMatchObject({ offline: true });
    await expect(sendDebts([])).rejects.toMatchObject({ offline: true });
  });

  it("an expired session (401) keeps the outbox and stops the run calmly", async () => {
    const db = await openTestDiary();
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    stub(async () => json(401, { code: "SESSION_EXPIRED", message: "x" }));
    expect(await syncOutbox(db, sendEntries, sendDebts)).toEqual({ state: "needs-signin", pending: 1 });
    expect(await outboxCounts(db)).toEqual({ pending: 1, rejected: 0 });
    stub(async () => {
      throw new TypeError("Network request failed");
    });
    expect(await syncOutbox(db, sendEntries, sendDebts)).toEqual({ state: "offline", pending: 1 });
    await db.close();
  });

  it("asks GET /v1/entries/changes with since, cursor and limit", async () => {
    stub(async () => json(200, { items: [], nextCursor: null }));
    expect(await fetchEntryChanges({ since: "2026-12-01T00:00:00.000Z", cursor: "p2", limit: 100 })).toEqual({ items: [], nextCursor: null });
    const url = new URL(seen[0].url);
    expect(url.pathname).toBe("/v1/entries/changes");
    expect(Object.fromEntries(url.searchParams)).toEqual({ since: "2026-12-01T00:00:00.000Z", cursor: "p2", limit: "100" });
  });

  it("reads GET /v1/debts and GET /v1/business (404 means no business)", async () => {
    stub(async (r) => (new URL(r.url).pathname === "/v1/debts" ? json(200, { items: [{ id: "d1" }] }) : json(404, { code: "NOT_FOUND", message: "x" })));
    expect(await fetchDebts()).toEqual([{ id: "d1" }]);
    expect(await fetchBusiness()).toBeNull();
    stub(async () => json(200, { name: "Ike's Kitchen", startedOn: "2026-09-01", openingCashKobo: null, paused: false, createdAt: "2026-09-01T00:00:00.000Z" }));
    expect(await fetchBusiness()).toEqual({ name: "Ike's Kitchen", startedOn: "2026-09-01", openingCashKobo: null, paused: false, sells: null });
    stub(async () => json(401, { code: "SESSION_EXPIRED", message: "x" }));
    await expect(fetchBusiness()).rejects.toMatchObject({ status: 401 });
  });
});
