// Sign-out order (spec 13.2): stop sync, count, confirm with the number, push hook, server, token deleted LAST. Never clears the diary.
jest.mock("expo-network", () => ({ getNetworkStateAsync: jest.fn(async () => ({})), addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })) }));
jest.mock("expo-sqlite", () => ({ openDatabaseAsync: jest.fn(), deleteDatabaseAsync: jest.fn(), defaultDatabaseDirectory: "/data/SQLite" }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));

/* eslint-disable import/first */
import * as SecureStore from "expo-secure-store";

import { prepareSignOut } from "@/lib/offline-sync/cycle";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry, unsyncedCount } from "@/lib/offline-sync/outbox";
import { bindOwner, ownerOf } from "@/lib/offline-sync/owner";
import { openTestDiary } from "@/test/diary";

import { getSession, resetSessionForTests, setProfile, startSession } from "./session";
import { setPushUnregister, signOut, type SignOutDeps } from "./sign-out";
import { SESSION_KEY } from "./token-store";
/* eslint-enable import/first */

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
let db: PennyPlanDb;
let order: string[];
let deps: Partial<SignOutDeps>;

beforeEach(async () => {
  store.clear();
  resetSessionForTests();
  db = await openTestDiary();
  await bindOwner(db, "user-ada");
  await startSession("tok.sig");
  await setProfile("user-ada", "ada@example.com");
  order = [];
  deps = {
    stopSync: () => order.push("stop sync"),
    prepare: async (d) => {
      order.push("prepare");
      return prepareSignOut(d);
    },
    endServerSession: async (token) => {
      order.push(`server sign-out with ${token === "tok.sig" ? "the token" : "something else"}`);
      return "ended";
    },
    forgetGoogle: async () => void order.push("forget google"),
    restartSync: () => order.push("restart sync"),
  };
  setPushUnregister(async () => void order.push("unregister push (M9)"));
});
afterEach(async () => {
  setPushUnregister(null);
  await db.close().catch(() => undefined);
});

describe("signing out", () => {
  it("with unsent work: confirms with the number, keeps the outbox, and deletes the token LAST", async () => {
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    await createEntry(db, { type: "EXPENSE", amountKobo: 50_000 });
    const asked: number[] = [];
    const deleteSpy = SecureStore.deleteItemAsync as jest.Mock;
    deleteSpy.mockImplementationOnce(async (key: string) => {
      order.push("delete token");
      store.delete(key);
    });
    const result = await signOut({
      db,
      confirmUnsent: async (n) => {
        asked.push(n);
        order.push("confirm");
        return true;
      },
      deps,
    });
    expect(result).toBe("signed-out");
    expect(asked).toEqual([2]);
    expect(order).toEqual(["stop sync", "prepare", "confirm", "unregister push (M9)", "server sign-out with the token", "forget google", "delete token"]);
    expect(store.has(SESSION_KEY)).toBe(false);
    expect(getSession()).toEqual({ status: "signed-out" });
    // Never clearLocalData: the work and the owner stay for this person's next sign-in.
    expect(await unsyncedCount(db)).toBe(2);
    expect(await ownerOf(db)).toBe("user-ada");
  });

  it("'Stay signed in' changes nothing and starts the sync again", async () => {
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    const result = await signOut({ db, confirmUnsent: async () => false, deps });
    expect(result).toBe("kept");
    expect(order).toEqual(["stop sync", "prepare", "restart sync"]);
    expect(store.has(SESSION_KEY)).toBe(true);
    expect(getSession()).toMatchObject({ status: "signed-in", userId: "user-ada" });
  });

  it("with nothing unsent: no question", async () => {
    const confirm = jest.fn(async () => true);
    expect(await signOut({ db, confirmUnsent: confirm, deps })).toBe("signed-out");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("no signal, or a push problem, never stops signing out", async () => {
    setPushUnregister(async () => {
      throw new Error("push down");
    });
    deps.endServerSession = async () => "offline";
    expect(await signOut({ db, confirmUnsent: async () => true, deps })).toBe("signed-out");
    expect(store.has(SESSION_KEY)).toBe(false);
  });
});
