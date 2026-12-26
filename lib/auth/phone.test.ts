// What happens on the phone once a session exists (lib/offline-sync/CLAUDE.md): claim, then sync; the mismatch fallback.
jest.mock("expo-network", () => ({ getNetworkStateAsync: jest.fn(async () => ({})), addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })) }));
jest.mock("expo-sqlite", () => ({ openDatabaseAsync: jest.fn(), deleteDatabaseAsync: jest.fn(), defaultDatabaseDirectory: "/data/SQLite" }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));

/* eslint-disable import/first */
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry, unsyncedCount } from "@/lib/offline-sync/outbox";
import { bindOwner, ownerOf } from "@/lib/offline-sync/owner";
import { openTestDiary } from "@/test/diary";

import type { SyncOutcome } from "@/lib/offline-sync/sync";
import { startSyncTriggers } from "@/lib/offline-sync/triggers";

import { clearOtherPersonsWork, getPhone, requestSync, resetPhone, startPhone, subscribeSyncChanges, type PhoneDeps } from "./phone";
import { getSession, getUserId, resetSessionForTests, setProfile, startSession } from "./session";
/* eslint-enable import/first */

let db: PennyPlanDb;
let stop: jest.Mock & { request: jest.Mock };
let deps: PhoneDeps & { claim: jest.Mock; start: jest.Mock };

beforeEach(async () => {
  db = await openTestDiary();
  resetSessionForTests();
  resetPhone();
  await startSession("tok.sig");
  await setProfile("user-ada", "ada@example.com");
  stop = Object.assign(jest.fn(), { request: jest.fn() });
  deps = { claim: jest.fn(async () => "ok"), start: jest.fn(() => stop) } as never;
});
afterEach(async () => {
  resetPhone();
  await db.close().catch(() => undefined);
});

describe("after signing in", () => {
  it("claims the phone, then starts the sync with a getter for the CURRENT session", async () => {
    expect(await startPhone(db, "user-ada", deps)).toBe("ok");
    expect(deps.claim).toHaveBeenCalledWith(db, "user-ada");
    expect(deps.start).toHaveBeenCalledTimes(1);
    const [onDb, getter] = deps.start.mock.calls[0];
    expect(onDb).toBe(db);
    expect(getter).toBe(getUserId);
    expect(getPhone()).toMatchObject({ claim: "ok", userId: "user-ada" });
  });

  it("starts only once per person", async () => {
    await startPhone(db, "user-ada", deps);
    await startPhone(db, "user-ada", deps);
    expect(deps.start).toHaveBeenCalledTimes(1);
  });

  it("'mismatch': shows the fallback with the unsent count, never syncs and never clears on its own", async () => {
    await bindOwner(db, "user-bola");
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    await createEntry(db, { type: "EXPENSE", amountKobo: 50_000 });
    deps.claim.mockResolvedValueOnce("mismatch");
    expect(await startPhone(db, "user-ada", deps)).toBe("mismatch");
    expect(getPhone()).toMatchObject({ claim: "mismatch", otherUnsent: 2 });
    expect(deps.start).not.toHaveBeenCalled();
    expect(await unsyncedCount(db)).toBe(2); // still there, waiting for the person to choose
  });

  it("a storage problem while claiming is treated as 'mismatch', never as a sync into the wrong diary", async () => {
    deps.claim.mockRejectedValueOnce(new Error("disk"));
    expect(await startPhone(db, "user-ada", deps)).toBe("mismatch");
    expect(deps.start).not.toHaveBeenCalled();
  });

  it("'Clear and start fresh' removes the other account's work only when chosen, then syncs this person", async () => {
    await bindOwner(db, "user-bola");
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    deps.claim.mockResolvedValueOnce("mismatch");
    await startPhone(db, "user-ada", deps);
    deps.claim.mockImplementationOnce(async (d: PennyPlanDb, id: string) => bindOwner(d, id));
    expect(await clearOtherPersonsWork(db, deps)).toBe("ok");
    expect(await unsyncedCount(db)).toBe(0);
    expect(await ownerOf(db)).toBe("user-ada");
    expect(deps.start).toHaveBeenCalledTimes(1);
  });

  it("a 'needs-signin' outcome ends the session; the outbox is kept", async () => {
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    await startPhone(db, "user-ada", deps);
    const onOutcome = deps.start.mock.calls[0][2] as (o: unknown) => void;
    onOutcome({ state: "needs-signin", pending: 1 });
    await new Promise((r) => setTimeout(r, 0));
    expect(getSession()).toMatchObject({ status: "expired", userId: "user-ada" });
    expect(await unsyncedCount(db)).toBe(1);
  });

  it("the sync mark follows the outcome: waiting while something is queued, offline when there is no signal", async () => {
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    await startPhone(db, "user-ada", deps);
    const onOutcome = deps.start.mock.calls[0][2] as (o: unknown) => void;
    onOutcome({ state: "offline", pending: 1 });
    await new Promise((r) => setTimeout(r, 20));
    expect(getPhone()).toMatchObject({ sync: "offline", pending: 1 });
    onOutcome({ state: "synced", sent: 0, rejected: 0 });
    await new Promise((r) => setTimeout(r, 20));
    expect(getPhone()).toMatchObject({ sync: "waiting", pending: 1 });
  });
});

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const outcomeOf = () => deps.start.mock.calls[0][2] as (o: SyncOutcome) => void;

describe("requestSync: a screen saved a change on the phone", () => {
  it("moves the pending count at once, then asks the sync triggers for a cycle", async () => {
    await startPhone(db, "user-ada", deps);
    expect(getPhone().pending).toBe(0);
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    await requestSync();
    expect(getPhone()).toMatchObject({ pending: 1, sync: "waiting" });
    expect(stop.request).toHaveBeenCalledTimes(1);
  });

  it("keeps the calm 'offline' mark while there is no signal, and still counts the change", async () => {
    await startPhone(db, "user-ada", deps);
    outcomeOf()({ state: "offline", pending: 0 });
    await tick();
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    await requestSync();
    expect(getPhone()).toMatchObject({ pending: 1, sync: "offline" });
  });

  it("does nothing when signed out", async () => {
    await startPhone(db, "user-ada", deps);
    resetSessionForTests();
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    await requestSync();
    expect(getPhone().pending).toBe(0);
    expect(stop.request).not.toHaveBeenCalled();
  });

  it("does nothing before the phone is claimed, or when the claim failed (the fallback screen)", async () => {
    await requestSync(); // never started
    deps.claim.mockResolvedValueOnce("mismatch");
    await startPhone(db, "user-ada", deps);
    await requestSync();
    expect(getPhone()).toMatchObject({ claim: "mismatch", pending: 0 });
    expect(stop.request).not.toHaveBeenCalled();
  });

  it("does nothing after the sign-in expired: the outbox waits for 'Sign in'", async () => {
    await startPhone(db, "user-ada", deps);
    outcomeOf()({ state: "needs-signin", pending: 0 });
    await tick();
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    await requestSync();
    expect(stop.request).not.toHaveBeenCalled();
    expect(await unsyncedCount(db)).toBe(1);
  });

  it("does nothing once the sync is stopped (signing out)", async () => {
    await startPhone(db, "user-ada", deps);
    resetPhone();
    await requestSync();
    expect(stop.request).not.toHaveBeenCalled();
  });

  it("through the real triggers: 3 quick saves make at most one running cycle and one follow-up; with no signal, none", async () => {
    let network: (online: boolean) => void = () => undefined;
    const finishers: ((o: SyncOutcome) => void)[] = [];
    deps.start.mockImplementation((_db: PennyPlanDb, _who: unknown, onOutcome: (o: SyncOutcome) => void) =>
      startSyncTriggers({
        runCycle: () => new Promise<SyncOutcome>((resolve) => finishers.push(resolve)),
        pendingCount: async () => 0,
        subscribeNetwork: (cb) => ((network = cb), () => undefined),
        subscribeForeground: () => () => undefined,
        onOutcome,
        setTimer: () => null,
        clearTimer: () => undefined,
      }),
    );
    await startPhone(db, "user-ada", deps);
    expect(finishers).toHaveLength(1); // the start cycle, still running
    await createEntry(db, { type: "EXPENSE", amountKobo: 1 });
    await Promise.all([requestSync(), requestSync(), requestSync()]);
    expect(finishers).toHaveLength(1);
    finishers.shift()?.({ state: "synced", sent: 1, rejected: 0 });
    await tick();
    expect(finishers).toHaveLength(1); // one follow-up
    finishers.shift()?.({ state: "nothing" });
    await tick();
    expect(finishers).toHaveLength(0);

    network(false);
    await createEntry(db, { type: "EXPENSE", amountKobo: 2 });
    await requestSync();
    await tick();
    expect(finishers).toHaveLength(0); // no signal: no cycle
    expect(getPhone().pending).toBe(2); // but the count moved
  });
});

describe("subscribeSyncChanges: refreshing what is worked out from the diary", () => {
  it("tells listeners once after a cycle that sent or pulled something, never after an empty or failed one", async () => {
    const changed = jest.fn();
    const unsubscribe = subscribeSyncChanges(changed);
    await startPhone(db, "user-ada", deps);
    outcomeOf()({ state: "nothing" });
    outcomeOf()({ state: "offline", pending: 1 });
    outcomeOf()({ state: "busy" });
    outcomeOf()({ state: "blocked", pending: 1 });
    await tick();
    expect(changed).not.toHaveBeenCalled();
    outcomeOf()({ state: "synced", sent: 2, rejected: 0 });
    await tick();
    expect(changed).toHaveBeenCalledTimes(1);
    outcomeOf()({ state: "nothing", pulled: 3 });
    await tick();
    expect(changed).toHaveBeenCalledTimes(2);
    unsubscribe();
    outcomeOf()({ state: "synced", sent: 1, rejected: 0 });
    await tick();
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("a listener that throws never stops the others or the sync mark", async () => {
    const second = jest.fn();
    const a = subscribeSyncChanges(() => {
      throw new Error("boom");
    });
    const b = subscribeSyncChanges(second);
    await startPhone(db, "user-ada", deps);
    outcomeOf()({ state: "synced", sent: 1, rejected: 0 });
    await tick();
    expect(second).toHaveBeenCalledTimes(1);
    expect(getPhone().sync).toBe("saved");
    a();
    b();
  });
});
