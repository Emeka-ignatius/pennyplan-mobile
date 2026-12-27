// Delete account (Play requirement, spec 4.1/13.2): the server is asked with the exact phrase, THEN the phone is cleared
// (unsent work included, the account is gone), THEN lib/auth's own sign-out runs and the gate ends on sign-in. If the
// server does not answer yes, nothing on the phone is touched and the sync starts again.
jest.mock("expo-network", () => ({ getNetworkStateAsync: jest.fn(async () => ({})), addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })) }));
jest.mock("expo-sqlite", () => ({ openDatabaseAsync: jest.fn(), deleteDatabaseAsync: jest.fn(), defaultDatabaseDirectory: "/data/SQLite" }));
jest.mock("expo-file-system", () => ({ File: jest.fn(), Directory: { pickDirectoryAsync: jest.fn() } }));

/* eslint-disable import/first */
import * as SecureStore from "expo-secure-store";

import { gateFor } from "@/lib/auth/gate";
import { getSession, resetSessionForTests, setProfile, startSession } from "@/lib/auth/session";
import { setPushUnregister, signOut, type SignOutDeps } from "@/lib/auth/sign-out";
import { SESSION_KEY } from "@/lib/auth/token-store";
import { prepareSignOut } from "@/lib/offline-sync/cycle";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createDebt } from "@/lib/offline-sync/debts";
import { createEntry, unsyncedCount } from "@/lib/offline-sync/outbox";
import { bindOwner, ownerOf } from "@/lib/offline-sync/owner";
import { unregisterForSignOut } from "@/lib/push/push";
import { REGISTERED_KEY } from "@/lib/push/store";
import { DELETE_PHRASE } from "@/lib/queries/account";
import { openTestDiary, peek } from "@/test/diary";

import { deleteAccount, type DeleteAccountDeps } from "./delete-account";
/* eslint-enable import/first */

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
let db: PennyPlanDb;
let order: string[];
let requests: { method: string; path: string; body: unknown; auth: string | null }[];
let answer: () => Promise<Response>;
const original = globalThis.fetch;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** lib/auth's real signOut, with only its outside doors (server, Google, sync triggers) replaced. */
const realSignOut: DeleteAccountDeps["signOut"] = (options) => {
  const doors: Partial<SignOutDeps> = {
    stopSync: () => void order.push("sign-out: stop sync"),
    prepare: async (d) => {
      order.push("sign-out: count unsent");
      return prepareSignOut(d);
    },
    endServerSession: async () => {
      order.push("sign-out: server");
      return "ended";
    },
    forgetGoogle: async () => void order.push("sign-out: forget google"),
    restartSync: () => void order.push("sign-out: restart sync"),
  };
  return signOut({ ...options, deps: { ...options.deps, ...doors } });
};

const deps = (): Partial<DeleteAccountDeps> => ({
  stopSync: () => void order.push("stop sync"),
  waitForSync: async (d) => {
    order.push("wait for sync");
    return prepareSignOut(d);
  },
  restartSync: () => void order.push("restart sync"),
  signOut: realSignOut,
});

beforeEach(async () => {
  store.clear();
  resetSessionForTests();
  db = await openTestDiary();
  await bindOwner(db, "user-ada");
  await startSession("tok.sig");
  await setProfile("user-ada", "ada@example.com");
  order = [];
  requests = [];
  answer = async () => json(200, { deleted: true });
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    const text = await request.text();
    requests.push({ method: request.method, path: url.pathname, body: text ? JSON.parse(text) : null, auth: request.headers.get("authorization") });
    order.push(`${request.method} ${url.pathname}`);
    return answer();
  }) as typeof fetch;
});
afterEach(async () => {
  globalThis.fetch = original;
  await db.close().catch(() => undefined);
});

describe("deleting the account", () => {
  it("asks the server with the exact phrase and the sign-in, then clears the phone (unsent too), then signs out", async () => {
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    await createEntry(db, { type: "EXPENSE", amountKobo: 45_000 });
    await createDebt(db, { personName: "Bisi", initialKobo: 500_000 });
    expect(await unsyncedCount(db)).toBe(3); // two entries and a debt

    await expect(deleteAccount({ db, deps: deps() })).resolves.toBe("deleted");

    // the API call
    expect(requests).toEqual([{ method: "DELETE", path: "/v1/me", body: { confirmation: DELETE_PHRASE }, auth: "Bearer tok.sig" }]);
    // the order: nothing goes out half-way, the server says yes before anything on the phone is touched, sign-out last
    expect(order).toEqual(["stop sync", "wait for sync", "DELETE /v1/me", "sign-out: stop sync", "sign-out: count unsent", "sign-out: server", "sign-out: forget google"]);
    // what is cleared: every entry, debt and both outboxes, and the owner
    expect(await peek.entryCount(db)).toBe(0);
    expect(await peek.outboxCount(db)).toBe(0);
    expect(await peek.debtCount(db)).toBe(0);
    expect(await peek.debtOutboxCount(db)).toBe(0);
    expect(await ownerOf(db)).toBeNull();
    // signed out: the token is gone from the Keystore and the gate goes to sign-in
    expect(store.has(SESSION_KEY)).toBe(false);
    expect(getSession()).toEqual({ status: "signed-out" });
    expect(gateFor({ session: getSession(), version: "ok", phone: { claim: "idle", userId: null } })).toBe("signed-out");
  });

  it("push: never calls the API for a phone the account deletion already removed; only forgets it on the phone", async () => {
    setPushUnregister(unregisterForSignOut); // as startPush does
    store.set(REGISTERED_KEY, JSON.stringify({ userId: "user-ada", token: "ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]", deviceId: "install-0001", appVersion: "1.0.0" }));
    try {
      await expect(deleteAccount({ db, deps: deps() })).resolves.toBe("deleted");
    } finally {
      setPushUnregister(null);
    }
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(["DELETE /v1/me"]);
    expect(store.has(REGISTERED_KEY)).toBe(false);
    expect(getSession()).toEqual({ status: "signed-out" });
  });

  it("never asks 'sign out with unsent work?': the work belonged to the account that is gone", async () => {
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    const asked: number[] = [];
    await deleteAccount({
      db,
      deps: {
        ...deps(),
        signOut: (options) => realSignOut({ ...options, confirmUnsent: async (n) => (asked.push(n), options.confirmUnsent(n)) }),
      },
    });
    expect(asked).toEqual([]);
    expect(getSession()).toEqual({ status: "signed-out" });
  });

  it("with no signal: nothing on the phone is cleared, the person stays signed in, the sync starts again, and it says so", async () => {
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    globalThis.fetch = (async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;

    await expect(deleteAccount({ db, deps: deps() })).rejects.toMatchObject({ offline: true });

    expect(order).toEqual(["stop sync", "wait for sync", "restart sync"]);
    expect(await unsyncedCount(db)).toBe(1);
    expect(await peek.entryCount(db)).toBe(1);
    expect(await ownerOf(db)).toBe("user-ada");
    expect(getSession()).toMatchObject({ status: "signed-in", userId: "user-ada" });
    expect(store.has(SESSION_KEY)).toBe(true);
  });

  it("when the server refuses (the phrase, a problem): nothing is cleared and the person stays signed in", async () => {
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000 });
    answer = async () => json(400, { code: "CONFIRMATION_MISMATCH", message: "x" });

    await expect(deleteAccount({ db, deps: deps() })).rejects.toMatchObject({ status: 400 });

    expect(order).toEqual(["stop sync", "wait for sync", "DELETE /v1/me", "restart sync"]);
    expect(await unsyncedCount(db)).toBe(1);
    expect(getSession()).toMatchObject({ status: "signed-in" });
  });

  it("if clearing the phone has trouble, it still signs out (the account is already gone)", async () => {
    await expect(
      deleteAccount({
        db,
        deps: {
          ...deps(),
          clearPhone: async () => {
            order.push("clear phone (trouble)");
            throw new Error("disk");
          },
        },
      }),
    ).resolves.toBe("deleted");
    expect(order).toContain("clear phone (trouble)");
    expect(order.indexOf("clear phone (trouble)")).toBeLessThan(order.indexOf("sign-out: stop sync"));
    expect(getSession()).toEqual({ status: "signed-out" });
  });
});
