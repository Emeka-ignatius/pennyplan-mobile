// Native twin of the web's use-diary runSync (sync, then catch up only when nothing of ours was waiting), as one locked cycle.
import { FakeServer } from "@/test/fake-server";
import { openTestDiary, peek } from "@/test/diary";

import { rememberBusiness, runSyncCycle } from "./cycle";
import type { PennyPlanDb } from "./db";
import { createDebt, listDebts } from "./debts";
import { createEntry, recentEntries } from "./outbox";
import { bindOwner } from "./owner";
import { PULLED_UNTIL_KEY } from "./pull";
import { savedBusiness } from "./saved-business";
import { syncOutbox } from "./sync";

const ME = "user-ada";
let db: PennyPlanDb;
let server: FakeServer;
beforeEach(async () => {
  db = await openTestDiary();
  await bindOwner(db, ME);
  server = new FakeServer();
});
afterEach(async () => {
  await db.close().catch(() => undefined);
});

/** Another phone of the same person puts an entry on the server. */
async function fromAnotherPhone(amountKobo: number) {
  const other = await openTestDiary();
  const e = await createEntry(other, { type: "EXPENSE", amountKobo });
  await syncOutbox(other, server.sendEntries);
  await other.close();
  return e;
}

describe("one sync cycle", () => {
  it("catches up with entries and debts from elsewhere when nothing of ours is waiting", async () => {
    const e = await fromAnotherPhone(4_200);
    await server.sendDebts([{ kind: "debt", id: "d-1", direction: "I_OWE", personName: "Tunde", initialKobo: 9_000, clientUpdatedAt: new Date().toISOString(), deleted: false }]);
    expect(await runSyncCycle(db, ME, server.deps)).toEqual({ state: "nothing", pulled: 2 }); // one entry, one debt
    expect((await recentEntries(db)).map((x) => x.id)).toEqual([e.id]);
    expect((await listDebts(db)).map((v) => [v.debt.personName, v.figures.remainingKobo])).toEqual([["Tunde", 9_000]]);
    expect(await peek.meta(db, PULLED_UNTIL_KEY)).toBeDefined();
  });

  it("sends first and does not pull in the same run when it had something to send (it already has the answer)", async () => {
    let pulls = 0;
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    const outcome = await runSyncCycle(db, ME, { ...server.deps, fetchChanges: async (q) => (pulls++, server.fetchChanges(q)) });
    expect(outcome).toMatchObject({ state: "synced", sent: 1 });
    expect(pulls).toBe(0);
  });

  it("a catch-up with no signal is quiet and keeps what is on the phone", async () => {
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    await runSyncCycle(db, ME, server.deps);
    server.online = false;
    expect(await runSyncCycle(db, ME, server.deps)).toEqual({ state: "nothing" });
    expect(await recentEntries(db)).toHaveLength(1);
  });

  it("learns that a debt sent earlier was deleted on another phone", async () => {
    const d = await createDebt(db, { personName: "Mine", initialKobo: 100 });
    await runSyncCycle(db, ME, server.deps); // sent, and safely on the server before the next cycle's snapshot
    server.debts.clear(); // deleted elsewhere
    await runSyncCycle(db, ME, server.deps);
    expect(await listDebts(db)).toEqual([]);
    expect((await peek.debt(db, d.id))?.deleted).toBe(true);
  });

  it("says how much the catch-up brought (so the app refreshes its numbers), and nothing when it brought nothing", async () => {
    await fromAnotherPhone(4_200);
    expect(await runSyncCycle(db, ME, server.deps)).toEqual({ state: "nothing", pulled: 1 });
    expect(await runSyncCycle(db, ME, server.deps)).toEqual({ state: "nothing" }); // the same again: nothing new
  });

  it("calls are shared: two at once make one run", async () => {
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    const [a, b] = await Promise.all([runSyncCycle(db, ME, server.deps), runSyncCycle(db, ME, server.deps)]);
    expect(a).toEqual(b);
    expect(server.received).toHaveLength(1);
  });
});

describe("the business the phone remembers", () => {
  it("is saved from the server's answer, and 'none' is remembered too", async () => {
    const ikes = { name: "Ike's Kitchen", startedOn: "2026-09-01", openingCashKobo: 5_000_000, paused: false, sells: null };
    expect(await rememberBusiness(db, ME, async () => ikes)).toEqual(ikes);
    expect(await savedBusiness(db)).toEqual({ business: ikes });
    await rememberBusiness(db, ME, async () => null);
    expect(await savedBusiness(db)).toEqual({ business: null });
  });

  it("keeps what it had when the server cannot be reached", async () => {
    const ikes = { name: "Ike's Kitchen", startedOn: "2026-09-01", openingCashKobo: null, paused: true, sells: null };
    await rememberBusiness(db, ME, async () => ikes);
    await expect(rememberBusiness(db, ME, async () => Promise.reject(new TypeError("Network request failed")))).rejects.toThrow();
    expect(await savedBusiness(db)).toEqual({ business: ikes });
  });
});
