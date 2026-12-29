// Native only: the parked diary as its own SQLite file, every step of the switch safe to stop, and clearing that refuses unsent work.
import { FakeServer } from "@/test/fake-server";
import { createTestDriver, openTestDiary, peek } from "@/test/diary";

import { claimPhone, prepareSignOut, runSyncCycle } from "./cycle";
import { PennyPlanDb } from "./db";
import { addIncrease, createDebt } from "./debts";
import { isBusy } from "./lock";
import { createEntry, hasUnsynced, outboxCounts, recentEntries, unsyncedCount } from "./outbox";
import { bindOwner, clearLocalData, hasParked, ownerOf, parkedName, saveProfile, savedProfile, switchOwner, UnsentWorkError } from "./owner";
import { saveBusiness, savedBusiness } from "./saved-business";
import { syncOutbox } from "./sync";

const A = "user-ada";
const B = "user-bola";

async function phoneOf(owner = A) {
  const driver = createTestDriver();
  const db = await openTestDiary(driver);
  await bindOwner(db, owner);
  return { driver, db };
}

describe("the other person's unsent work goes to its own file", () => {
  it("parks entries AND debts in pennyplan-parked-<id>, a separate SQLite database, and the phone's diary is empty for the new person", async () => {
    const { driver, db } = await phoneOf();
    const e = await createEntry(db, { type: "EXPENSE", amountKobo: 100 });
    const d = await createDebt(db, { personName: "Tunde", initialKobo: 1_000 });
    await addIncrease(db, d.id, { amountKobo: 10 });
    await saveProfile(db, { id: A, name: "Ada", lang: "PCM" });
    await saveBusiness(db, A, { name: "Ada's Kitchen", startedOn: "2026-09-01", openingCashKobo: null, paused: false, sells: null });

    expect(await switchOwner(db, B)).toBe("ok");
    expect(await driver.exists(parkedName(A))).toBe(true);
    expect(await hasParked(db, A)).toBe(true);
    expect(await unsyncedCount(db)).toBe(0);
    expect(await recentEntries(db, 50, "all")).toEqual([]);
    expect(await peek.debtCount(db)).toBe(0);
    expect(await savedProfile(db)).toEqual({ ownerId: B, name: null, lang: "EN" });
    expect(await savedBusiness(db)).toBeNull();

    const parked = await PennyPlanDb.open(driver, parkedName(A));
    expect(await outboxCounts(parked)).toEqual({ pending: 3, rejected: 0 });
    expect((await peek.entry(parked, e.id))?.amountKobo).toBe(100);
    expect(await peek.meta(parked, "ownerId")).toBe(A);
    await parked.close();
    await db.close();
  });

  it("never sends the parked work from the new account, and gives it back, in order, when its owner signs in again", async () => {
    const server = new FakeServer();
    const { driver, db } = await phoneOf();
    const first = await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    const second = await createEntry(db, { type: "EXPENSE", amountKobo: 2 });

    expect(await claimPhone(db, B)).toBe("ok");
    const theirs = await createEntry(db, { type: "EXPENSE", amountKobo: 3 });
    expect(await runSyncCycle(db, B, server.deps)).toMatchObject({ state: "synced", sent: 1 });
    expect(server.received).toEqual([theirs.id]); // only B's own entry went out with B's session

    expect(await claimPhone(db, A)).toBe("ok");
    expect(await driver.exists(parkedName(A))).toBe(false); // handed back, then its copy deleted
    expect((await peek.outbox(db)).map((o) => o.entryId)).toEqual([first.id, second.id]);
    expect(await runSyncCycle(db, A, server.deps)).toMatchObject({ state: "synced", sent: 2 });
    expect(server.received).toEqual([theirs.id, first.id, second.id]);
    await db.close();
  });

  it("parks nothing when the other person had sent everything", async () => {
    const { driver, db } = await phoneOf();
    expect(await switchOwner(db, B)).toBe("ok");
    expect(await driver.exists(parkedName(A))).toBe(false);
    await db.close();
  });

  it("spells out characters a file name cannot hold, so two ids never share a parked file", () => {
    expect(parkedName("abc_DEF-123")).toBe("pennyplan-parked-abc_DEF-123");
    expect(parkedName("a/b")).not.toBe(parkedName("a_b"));
    expect(parkedName("../x")).not.toContain("/");
  });
});

describe("every step of the switch is safe to stop halfway", () => {
  it("stopped while writing the parked copy: the diary is untouched and still the first person's", async () => {
    const { driver, db } = await phoneOf();
    await createEntry(db, { type: "EXPENSE", amountKobo: 100 });
    driver.failNext(/^INSERT INTO outbox/); // writing the parked copy fails
    await expect(switchOwner(db, B)).rejects.toThrow("injected failure");
    expect(await ownerOf(db)).toBe(A);
    expect(await outboxCounts(db)).toEqual({ pending: 1, rejected: 0 });
    // and claimPhone turns that into the fallback, never a loss
    driver.failNext(/^INSERT INTO outbox/);
    expect(await claimPhone(db, B)).toBe("mismatch");
    expect(await outboxCounts(db)).toEqual({ pending: 1, rejected: 0 });
    // the next try goes through
    expect(await claimPhone(db, B)).toBe("ok");
    await db.close();
  });

  it("stopped while clearing: the clear rolls back, the diary is untouched, the parked copy is a spare", async () => {
    const { driver, db } = await phoneOf();
    const e = await createEntry(db, { type: "EXPENSE", amountKobo: 100 });
    driver.failNext(/^DELETE FROM debt_outbox$/); // part way through clearing the diary
    await expect(switchOwner(db, B)).rejects.toThrow("injected failure");
    expect(await ownerOf(db)).toBe(A);
    expect((await peek.outbox(db)).map((o) => o.entryId)).toEqual([e.id]);
    expect(await driver.exists(parkedName(A))).toBe(true);
    // done again later: the spare copy is replaced, and A still gets everything back
    expect(await switchOwner(db, B)).toBe("ok");
    expect(await switchOwner(db, A)).toBe("ok");
    expect((await peek.outbox(db)).map((o) => o.entryId)).toEqual([e.id]);
    await db.close();
  });

  it("the app dies after handing back but before the parked copy is deleted: nothing is lost, and the spare is harmless", async () => {
    const { driver, db } = await phoneOf();
    const e = await createEntry(db, { type: "EXPENSE", amountKobo: 100 });
    await switchOwner(db, B);
    const remove = driver.remove;
    driver.remove = async () => {
      throw new Error("killed before the delete");
    };
    expect(await switchOwner(db, A)).toBe("ok");
    driver.remove = remove;
    expect((await peek.outbox(db)).map((o) => o.entryId)).toEqual([e.id]);
    expect(await driver.exists(parkedName(A))).toBe(true); // a spare copy of what A now holds again
    // A hands the phone over again: the spare is replaced (everything in it is also in A's diary), nothing is lost
    expect(await switchOwner(db, B)).toBe("ok");
    expect(await switchOwner(db, A)).toBe("ok");
    expect((await peek.outbox(db)).map((o) => o.entryId)).toEqual([e.id]);
    await db.close();
  });

  it("never overwrites an older parked copy that holds unsent work this diary does not have", async () => {
    const { driver, db } = await phoneOf();
    const old = await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    await switchOwner(db, B); // A's entry parked
    // A signs in but the parked file cannot be read that day, so A starts fresh
    const open = driver.open;
    driver.open = async (name) => {
      if (name === parkedName(A)) throw new Error("cannot read the parked file today");
      return open(name);
    };
    expect(await switchOwner(db, A)).toBe("ok");
    driver.open = open;
    const fresh = await createEntry(db, { type: "EXPENSE", amountKobo: 2 });
    // someone else signs in: parking A's new work must NOT replace the old parked copy, so the switch stops and nothing is cleared
    await expect(switchOwner(db, B)).rejects.toThrow("older parked copy");
    expect((await peek.outbox(db)).map((o) => o.entryId)).toEqual([fresh.id]);
    const parked = await PennyPlanDb.open(driver, parkedName(A));
    expect((await peek.outbox(parked)).map((o) => o.entryId)).toEqual([old.id]);
    await parked.close();
    await db.close();
  });

  it("waits for a sync that is running, and no sync starts while the phone is being handed over", async () => {
    const { driver, db } = await phoneOf();
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    const order: string[] = [];
    let releaseSync!: () => void;
    const syncGate = new Promise<void>((r) => (releaseSync = r));
    const running = syncOutbox(db, async (entries) => {
      order.push("sending");
      await syncGate;
      order.push("answered");
      return { status: 200, results: entries.map((e) => ({ id: e.id, status: "rejected" as const, error: { code: "X", message: "x" } })) };
    });
    // hold the switch while it writes the parked copy, to look at the phone mid-switch
    let releaseSwitch!: () => void;
    const switchGate = new Promise<void>((r) => (releaseSwitch = r));
    let parking!: () => void;
    const parkingStarted = new Promise<void>((r) => (parking = r));
    const open = driver.open;
    driver.open = async (name) => {
      if (name === parkedName(A)) {
        parking();
        await switchGate;
      }
      return open(name);
    };
    await new Promise((r) => setTimeout(r, 20));
    const switching = switchOwner(db, B).then((r) => (order.push("switched"), r));
    await new Promise((r) => setTimeout(r, 20));
    expect(order).toEqual(["sending"]); // the switch waits for the running sync
    releaseSync();
    await running;
    await parkingStarted;
    expect(isBusy(db)).toBe(true);
    // while the switch runs, a sync answers "busy" and sends nothing
    const during = await syncOutbox(db, async () => {
      order.push("sent during switch");
      return { status: 200, results: [] };
    });
    expect(during).toEqual({ state: "busy" });
    releaseSwitch();
    expect(await switching).toBe("ok");
    driver.open = open;
    expect(order).toEqual(["sending", "answered", "switched"]);
    await db.close();
  });
});

describe("a sync never sends one person's diary with another person's session", () => {
  it("sends nothing while the phone still holds someone else's diary", async () => {
    const server = new FakeServer();
    const { db } = await phoneOf(A);
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    expect(await runSyncCycle(db, B, server.deps)).toEqual({ state: "not-owner", pending: 1 });
    expect(server.received).toEqual([]);
    await db.close();
  });

  it("stops between batches when the session changes, and when nobody is signed in it waits for sign-in", async () => {
    const server = new FakeServer();
    const { db } = await phoneOf(A);
    for (let i = 0; i < 250; i++) await createEntry(db, { type: "EXPENSE", amountKobo: 100 + i });
    let session: string | null = A;
    const signOutAfterFirstBatch = {
      ...server.deps,
      sendEntries: async (entries: Parameters<typeof server.sendEntries>[0]) => {
        const r = await server.sendEntries(entries);
        session = B; // someone else signed in while the first batch was in the air
        return r;
      },
    };
    expect(await runSyncCycle(db, () => session, signOutAfterFirstBatch)).toEqual({ state: "not-owner", pending: 50 });
    expect(server.received).toHaveLength(200);
    session = null;
    expect(await runSyncCycle(db, () => session, server.deps)).toEqual({ state: "needs-signin", pending: 50 });
    expect(server.received).toHaveLength(200);
    await db.close();
  });
});

describe("clearing the phone", () => {
  it("refuses while anything in either queue is unsent, and touches nothing", async () => {
    const { db } = await phoneOf();
    await createDebt(db, { personName: "Tunde", initialKobo: 100 });
    await expect(clearLocalData(db)).rejects.toMatchObject({ count: 1 });
    await expect(clearLocalData(db)).rejects.toBeInstanceOf(UnsentWorkError);
    expect(await hasUnsynced(db)).toBe(true);
    expect(await peek.debtCount(db)).toBe(1);
    await db.close();
  });

  it("refuses for a refused (rejected) item too: it has not reached the server", async () => {
    const { db } = await phoneOf();
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    await syncOutbox(db, async (entries) => ({ status: 200, results: entries.map((e) => ({ id: e.id, status: "rejected" as const, error: { code: "X", message: "x" } })) }));
    await expect(clearLocalData(db)).rejects.toBeInstanceOf(UnsentWorkError);
    expect(await outboxCounts(db)).toEqual({ pending: 0, rejected: 1 });
    await db.close();
  });

  it("clears once everything is acknowledged, or when the person explicitly chose to lose it", async () => {
    const server = new FakeServer();
    const { db } = await phoneOf();
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    await runSyncCycle(db, A, server.deps);
    await clearLocalData(db);
    expect(await recentEntries(db)).toEqual([]);
    await createEntry(db, { type: "EXPENSE", amountKobo: 2 });
    await clearLocalData(db, { discardUnsent: true });
    expect(await hasUnsynced(db)).toBe(false);
    await db.close();
  });
});

describe("signing out", () => {
  it("keeps unsent work on the phone, says how many, and waits for a running sync first", async () => {
    const { db } = await phoneOf();
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    await createDebt(db, { personName: "Tunde", initialKobo: 100 });
    let finished = false;
    const running = syncOutbox(db, async () => {
      await new Promise((r) => setTimeout(r, 30));
      finished = true;
      throw new TypeError("Network request failed");
    }, async () => {
      await new Promise((r) => setTimeout(r, 30));
      throw new TypeError("Network request failed");
    });
    const answer = await prepareSignOut(db);
    expect(finished || (await running).state === "offline").toBe(true);
    expect(answer).toEqual({ unsent: 2 });
    expect(await hasUnsynced(db)).toBe(true); // signing out never deletes anything
    await db.close();
  });
});

describe("claiming the phone at sign-in", () => {
  it("binds the first person, keeps the same person, and switches for someone else", async () => {
    const db = await openTestDiary();
    expect(await claimPhone(db, A)).toBe("ok");
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    expect(await claimPhone(db, A)).toBe("ok");
    expect(await hasUnsynced(db)).toBe(true);
    expect(await claimPhone(db, B)).toBe("ok");
    expect(await hasUnsynced(db)).toBe(false);
    expect(await ownerOf(db)).toBe(B);
    await db.close();
  });
});
