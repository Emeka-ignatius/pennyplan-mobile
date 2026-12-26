// What happens on the phone once a session exists (lib/offline-sync/CLAUDE.md): claim, then sync; the mismatch fallback.
jest.mock("expo-network", () => ({ getNetworkStateAsync: jest.fn(async () => ({})), addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })) }));
jest.mock("expo-sqlite", () => ({ openDatabaseAsync: jest.fn(), deleteDatabaseAsync: jest.fn(), defaultDatabaseDirectory: "/data/SQLite" }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));

/* eslint-disable import/first */
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry, unsyncedCount } from "@/lib/offline-sync/outbox";
import { bindOwner, ownerOf } from "@/lib/offline-sync/owner";
import { openTestDiary } from "@/test/diary";

import { clearOtherPersonsWork, getPhone, resetPhone, startPhone, type PhoneDeps } from "./phone";
import { getSession, getUserId, resetSessionForTests, setProfile, startSession } from "./session";
/* eslint-enable import/first */

let db: PennyPlanDb;
let stop: jest.Mock;
let deps: PhoneDeps & { claim: jest.Mock; start: jest.Mock };

beforeEach(async () => {
  db = await openTestDiary();
  resetSessionForTests();
  resetPhone();
  await startSession("tok.sig");
  await setProfile("user-ada", "ada@example.com");
  stop = jest.fn();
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
