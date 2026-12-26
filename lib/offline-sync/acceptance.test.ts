// Native only: the module's acceptance test and crash safety, on real SQLite files with a fake API that dedupes like the real one.
import { FakeServer } from "@/test/fake-server";
import { createTestDriver, openTestDiary, peek, restart } from "@/test/diary";

import { runSyncCycle } from "./cycle";
import { createDebt, recordRepayment } from "./debts";
import { createEntry, editEntry, hasUnsynced, outboxCounts, recentEntries } from "./outbox";
import { bindOwner } from "./owner";
import { syncOutbox } from "./sync";

const ME = "user-ada";

describe("the acceptance test: 20 entries with no signal, a restart, then the connection comes back", () => {
  it("all 20 reach the server exactly once, and a second phone pulls 20 with no duplicates", async () => {
    const server = new FakeServer();
    let phone = await openTestDiary();
    await bindOwner(phone, ME);

    server.online = false;
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) ids.push((await createEntry(phone, { type: "EXPENSE", amountKobo: 10_000 + i, note: `item ${i}` })).id);
    expect(await runSyncCycle(phone, ME, server.deps)).toEqual({ state: "offline", pending: 20 });
    expect(server.entries.size).toBe(0);

    phone = await restart(phone); // force-quit and open again
    expect(await outboxCounts(phone)).toEqual({ pending: 20, rejected: 0 });
    expect((await recentEntries(phone)).length).toBe(20);

    server.online = true;
    expect(await runSyncCycle(phone, ME, server.deps)).toEqual({ state: "synced", sent: 20, rejected: 0 });
    expect(server.entries.size).toBe(20);
    for (const id of ids) expect(server.timesReceived(id)).toBe(1);
    expect(await hasUnsynced(phone)).toBe(false);
    // a second run sends nothing more
    expect(await runSyncCycle(phone, ME, server.deps)).toEqual({ state: "nothing" });
    expect(server.received).toHaveLength(20);

    const second = await openTestDiary();
    await bindOwner(second, ME);
    expect(await runSyncCycle(second, ME, server.deps)).toEqual({ state: "nothing", pulled: 20 }); // nothing of its own: it catches up (all 20)
    const pulled = await recentEntries(second, 100);
    expect(pulled).toHaveLength(20);
    expect(new Set(pulled.map((e) => e.id))).toEqual(new Set(ids));
    // pulling again adds nothing
    await runSyncCycle(second, ME, server.deps);
    expect(await recentEntries(second, 100)).toHaveLength(20);
    await phone.close();
    await second.close();
  });
});

describe("crash safety", () => {
  it("the app is killed between the server's answer and marking it locally: after a restart nothing is lost or doubled", async () => {
    const server = new FakeServer();
    const driver = createTestDriver();
    let phone = await openTestDiary(driver);
    const a = await createEntry(phone, { type: "EXPENSE", amountKobo: 500 });
    const b = await createEntry(phone, { type: "EXPENSE", amountKobo: 700 });

    // The server stores both, then the phone dies before it can record the answer.
    driver.failNext(/^DELETE FROM outbox WHERE seq/);
    await expect(syncOutbox(phone, server.sendEntries)).rejects.toThrow("injected failure");
    expect(server.entries.size).toBe(2);
    driver.crash();

    phone = await openTestDiary(driver); // restart
    expect(await outboxCounts(phone)).toEqual({ pending: 2, rejected: 0 }); // the half-applied answer was rolled back: nothing dropped
    expect(await syncOutbox(phone, server.sendEntries)).toEqual({ state: "synced", sent: 2, rejected: 0 });
    expect(server.entries.size).toBe(2); // the repeat made no duplicate
    expect(await outboxCounts(phone)).toEqual({ pending: 0, rejected: 0 });
    expect((await peek.entry(phone, a.id))?.synced).toBe(true);
    expect((await peek.entry(phone, b.id))?.synced).toBe(true);
    await phone.close();
  });

  it("the app dies while the request is in the air (after the server saved it): the restart resends safely", async () => {
    const server = new FakeServer();
    const driver = createTestDriver();
    let phone = await openTestDiary(driver);
    const e = await createEntry(phone, { type: "INCOME", amountKobo: 90_000 });
    await syncOutbox(phone, async (entries) => {
      await server.sendEntries(entries); // the server has it
      driver.crash(); // and the phone is gone before the answer arrives
      throw new TypeError("Network request failed");
    }).catch(() => undefined); // (the app is dead: whatever the run says next never happens)
    phone = await openTestDiary(driver);
    expect(await outboxCounts(phone)).toEqual({ pending: 1, rejected: 0 });
    await syncOutbox(phone, server.sendEntries);
    expect(server.entries.size).toBe(1);
    expect(server.timesReceived(e.id)).toBe(2); // sent twice, kept once
    expect(await hasUnsynced(phone)).toBe(false);
    await phone.close();
  }, 15_000);

  it("saving an entry is all or nothing: if the queue row cannot be written, the entry is not half-saved", async () => {
    const driver = createTestDriver();
    const phone = await openTestDiary(driver);
    driver.failNext(/^INSERT INTO outbox/);
    await expect(createEntry(phone, { type: "EXPENSE", amountKobo: 100 })).rejects.toThrow("injected failure");
    expect(await peek.entryCount(phone)).toBe(0);
    expect(await peek.outboxCount(phone)).toBe(0);
    // and the next one works
    await createEntry(phone, { type: "EXPENSE", amountKobo: 100 });
    expect(await outboxCounts(phone)).toEqual({ pending: 1, rejected: 0 });
    await phone.close();
  });

  it("an entry is on the phone, committed, before any network call is made", async () => {
    const driver = createTestDriver();
    const phone = await openTestDiary(driver);
    const e = await createEntry(phone, { type: "EXPENSE", amountKobo: 100 });
    driver.crash(); // the app dies straight after the save, before any sync
    const again = await openTestDiary(driver);
    expect((await peek.entry(again, e.id))?.amountKobo).toBe(100);
    expect(await outboxCounts(again)).toEqual({ pending: 1, rejected: 0 });
    await again.close();
  });

  it("debts and repayments survive a restart and reach the server once, debts first", async () => {
    const server = new FakeServer();
    let phone = await openTestDiary();
    await bindOwner(phone, ME);
    server.online = false;
    const d = await createDebt(phone, { personName: "Tunde", initialKobo: 5_000_000 });
    const paid = await recordRepayment(phone, d.id, { amountKobo: 1_000_000 });
    await editEntry(phone, paid.id, { amountKobo: 1_500_000 });
    phone = await restart(phone);
    server.online = true;
    expect(await runSyncCycle(phone, ME, server.deps)).toEqual({ state: "synced", sent: 3, rejected: 0 });
    expect(server.debts.has(d.id)).toBe(true);
    expect(server.entries.get(paid.id)).toMatchObject({ amountKobo: 1_500_000, debtId: d.id });
    expect(await hasUnsynced(phone)).toBe(false);
    await phone.close();
  });
});
