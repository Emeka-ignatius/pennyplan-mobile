// Push on this phone (M9): registered once per token and again when it changes, never without an EAS project or
// permission, never asking for permission by itself, the channel made before any token, the sign-out hook called while
// the session still works (the real signOut), and nothing left running after stop.
jest.mock("expo-network", () => ({ getNetworkStateAsync: jest.fn(async () => ({})), addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })) }));
jest.mock("expo-sqlite", () => ({ openDatabaseAsync: jest.fn(), deleteDatabaseAsync: jest.fn(), defaultDatabaseDirectory: "/data/SQLite" }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));

const mockProject: { id: string | undefined } = { id: "11111111-2222-3333-4444-555555555555" };
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    get easConfig() {
      return mockProject.id ? { projectId: mockProject.id } : undefined;
    },
    expoConfig: { version: "1.0.0" },
  },
}));
const mockPhone = { claim: "ok", userId: "user-ada" as string | null };
jest.mock("@/lib/auth/phone", () => ({
  ...jest.requireActual("@/lib/auth/phone"),
  getPhone: () => ({ claim: mockPhone.claim, userId: mockPhone.userId, otherUnsent: 0, sync: "saved", pending: 0 }),
}));

/* eslint-disable import/first */
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";

import { getSession, resetSessionForTests, setProfile, startSession } from "@/lib/auth/session";
import { setPushUnregister, signOut, type SignOutDeps } from "@/lib/auth/sign-out";
import { SESSION_KEY } from "@/lib/auth/token-store";
import { prepareSignOut } from "@/lib/offline-sync/cycle";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { bindOwner } from "@/lib/offline-sync/owner";
import { openTestDiary } from "@/test/diary";

import { ensureChannels, REMINDERS_CHANNEL, syncPush, turnOff, turnOn, unregisterForSignOut, UNREGISTER_TIMEOUT_MS } from "./push";
import { hrefForNotification } from "./routing";
import { startPush } from "./start";
import { INSTALL_ID_KEY, OFF_KEY, REGISTERED_KEY } from "./store";
/* eslint-enable import/first */

type Mock = typeof Notifications & {
  __reset: () => void;
  __calls: string[];
  __setPermission: (p: { status: string; canAskAgain: boolean }) => void;
  __setAnswer: (p: { status: string; canAskAgain: boolean }) => void;
  __setToken: (t: string) => void;
  __setTokenThrows: (on: boolean) => void;
  __setLastResponse: (r: unknown) => void;
  __emitToken: () => void;
  __emitResponse: (r: unknown) => void;
  __response: (data: Record<string, unknown>, action?: string, id?: string) => unknown;
  __handler: () => { handleNotification: (n: unknown) => Promise<Record<string, unknown>> } | null;
  __listenerCounts: () => { token: number; response: number };
};
const N = Notifications as Mock;
const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const TOKEN_A = "ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]";
const TOKEN_B = "ExponentPushToken[bbbbbbbbbbbbbbbbbbbb]";

interface Sent {
  method: string;
  path: string;
  body: Record<string, unknown> | null;
  auth: string | null;
}
let sent: Sent[];
let answer: (call: Sent) => Promise<Response> | Response;
const original = globalThis.fetch;
const noContent = () => new Response(null, { status: 204 });
const pushCalls = () => sent.filter((c) => c.path === "/v1/push/devices");

beforeEach(async () => {
  store.clear();
  N.__reset();
  resetSessionForTests();
  mockProject.id = "11111111-2222-3333-4444-555555555555";
  mockPhone.claim = "ok";
  mockPhone.userId = "user-ada";
  await startSession("tok.sig");
  await setProfile("user-ada", "ada@example.com");
  sent = [];
  answer = noContent;
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    const text = await request.text();
    const call: Sent = { method: request.method, path: url.pathname, body: text ? JSON.parse(text) : null, auth: request.headers.get("authorization") };
    sent.push(call);
    return answer(call);
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = original;
  setPushUnregister(null);
});

describe("registering this phone", () => {
  it("registers once per token: the API's exact body, a stable install id, and nothing sent again when nothing changed", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    await expect(syncPush("user-ada")).resolves.toBe("registered");
    await expect(syncPush("user-ada")).resolves.toBe("unchanged");
    await expect(syncPush("user-ada")).resolves.toBe("unchanged");

    expect(pushCalls()).toHaveLength(1);
    const [put] = pushCalls();
    expect(put.method).toBe("PUT");
    expect(put.auth).toBe("Bearer tok.sig");
    expect(put.body).toEqual({ token: TOKEN_A, provider: "EXPO", platform: expect.stringMatching(/^(ANDROID|IOS)$/), deviceId: store.get(INSTALL_ID_KEY), appVersion: "1.0.0" });
    expect(put.body?.deviceId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(N.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: "11111111-2222-3333-4444-555555555555" });
  });

  it("two at once (sign-in and a token change together) still send once", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    await Promise.all([syncPush("user-ada"), syncPush("user-ada")]);
    expect(pushCalls()).toHaveLength(1);
  });

  it("registers again when the phone's push service hands out a new token, with the same install id", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    const stop = startPush(() => undefined);
    await syncPush("user-ada");
    N.__setToken(TOKEN_B);
    N.__emitToken();
    for (let i = 0; i < 20 && pushCalls().length < 2; i += 1) await new Promise((r) => setImmediate(r)); // the listener's run, by itself
    stop();

    expect(pushCalls().map((c) => c.body?.token)).toEqual([TOKEN_A, TOKEN_B]);
    expect(pushCalls()[0].body?.deviceId).toBe(pushCalls()[1].body?.deviceId);
  });

  it("registers again for a different person, and after an app update", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    await syncPush("user-ada");
    store.set(REGISTERED_KEY, JSON.stringify({ ...JSON.parse(store.get(REGISTERED_KEY)!), appVersion: "0.9.0" }));
    await expect(syncPush("user-ada")).resolves.toBe("registered");
    store.set(REGISTERED_KEY, JSON.stringify({ ...JSON.parse(store.get(REGISTERED_KEY)!), userId: "user-bisi" }));
    await expect(syncPush("user-ada")).resolves.toBe("registered");
    expect(pushCalls()).toHaveLength(3);
  });

  it("without an EAS project (before `eas init`): a calm no-op, no token asked, nothing sent, nothing thrown", async () => {
    mockProject.id = undefined;
    N.__setPermission({ status: "granted", canAskAgain: true });
    const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
    await expect(syncPush("user-ada")).resolves.toBe("no-project");
    await expect(turnOn("user-ada")).resolves.toBe("not-ready");
    expect(N.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
    info.mockRestore();
  });

  it("without permission: nothing asked, no token, nothing sent (only a tap asks)", async () => {
    for (const p of [
      { status: "undetermined", canAskAgain: true },
      { status: "denied", canAskAgain: true },
      { status: "denied", canAskAgain: false },
    ]) {
      N.__setPermission(p);
      await expect(syncPush("user-ada")).resolves.toBe("no-permission");
    }
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(N.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it("not this person's claimed phone (signed out, or the claim is for someone else): nothing sent", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    mockPhone.userId = "user-bisi";
    await expect(syncPush("user-ada")).resolves.toBe("not-signed-in");
    mockPhone.claim = "claiming";
    mockPhone.userId = "user-ada";
    await expect(syncPush("user-ada")).resolves.toBe("not-signed-in");
    expect(sent).toEqual([]);
  });

  it("makes the Android channel `reminders` (and the Log a spend button) before asking for any token", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    await syncPush("user-ada");
    const calls = N.__calls;
    expect(calls.indexOf(`channel:${REMINDERS_CHANNEL}`)).toBeGreaterThanOrEqual(0);
    expect(calls.indexOf(`channel:${REMINDERS_CHANNEL}`)).toBeLessThan(calls.indexOf("token"));
    expect(N.setNotificationChannelAsync).toHaveBeenCalledWith("reminders", expect.objectContaining({ name: "Reminders", importance: N.AndroidImportance.DEFAULT }));
    expect(N.setNotificationCategoryAsync).toHaveBeenCalledWith("log-spend", [{ identifier: "log-spend", buttonTitle: "Log a spend", options: { opensAppToForeground: true } }]);
  });

  it("no token from the phone (no Play services, no signal to Expo): calm, nothing sent", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    N.__setTokenThrows(true);
    await expect(syncPush("user-ada")).resolves.toBe("no-token");
    expect(sent).toEqual([]);
  });

  it("offline: says so, keeps nothing as sent, and sends next time", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    answer = () => {
      throw new TypeError("Network request failed");
    };
    await expect(syncPush("user-ada")).resolves.toBe("offline");
    expect(store.has(REGISTERED_KEY)).toBe(false);
    answer = noContent;
    await expect(syncPush("user-ada")).resolves.toBe("registered");
  });

  it("never puts the token or the install id in a query key, a log line or an error", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => undefined));
    answer = () => new Response(JSON.stringify({ code: "VALIDATION", message: "x" }), { status: 400, headers: { "content-type": "application/json" } });
    await expect(syncPush("user-ada")).resolves.toBe("problem");
    const logged = JSON.stringify(spies.map((s) => s.mock.calls));
    expect(logged).not.toContain(TOKEN_A);
    expect(logged).not.toContain(store.get(INSTALL_ID_KEY));
    for (const s of spies) s.mockRestore();
  });
});

describe("turning reminders on and off on this phone", () => {
  it("first time: makes the channel, THEN asks, then registers", async () => {
    await expect(turnOn("user-ada")).resolves.toBe("on");
    expect(N.__calls.indexOf(`channel:${REMINDERS_CHANNEL}`)).toBeLessThan(N.__calls.indexOf("permission:ask"));
    expect(N.__calls.indexOf("permission:ask")).toBeLessThan(N.__calls.indexOf("token"));
    expect(pushCalls().map((c) => c.method)).toEqual(["PUT"]);
  });

  it("said no now: 'blocked', nothing sent", async () => {
    N.__setAnswer({ status: "denied", canAskAgain: false });
    await expect(turnOn("user-ada")).resolves.toBe("blocked");
    expect(sent).toEqual([]);
  });

  it("Android won't ask again: never asks, says 'blocked'", async () => {
    N.__setPermission({ status: "denied", canAskAgain: false });
    await expect(turnOn("user-ada")).resolves.toBe("blocked");
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("off: the API forgets this install, and the app never registers again by itself until switched on", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    await syncPush("user-ada");
    const deviceId = store.get(INSTALL_ID_KEY);
    await expect(turnOff("user-ada")).resolves.toBe("off");
    expect(pushCalls().at(-1)).toMatchObject({ method: "DELETE", body: { deviceId } });
    expect(store.get(OFF_KEY)).toBe("user-ada");
    await expect(syncPush("user-ada")).resolves.toBe("off");
    expect(pushCalls()).toHaveLength(2);
    await expect(turnOn("user-ada")).resolves.toBe("on");
    expect(pushCalls().map((c) => c.method)).toEqual(["PUT", "DELETE", "PUT"]);
  });

  it("off with no signal: forgets the phone at the next chance", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    await syncPush("user-ada");
    answer = () => {
      throw new TypeError("Network request failed");
    };
    await expect(turnOff("user-ada")).resolves.toBe("later");
    answer = noContent;
    await expect(syncPush("user-ada")).resolves.toBe("unregistered");
    expect(pushCalls().map((c) => c.method)).toEqual(["PUT", "DELETE", "DELETE"]);
  });
});

describe("signing out (lib/auth's real signOut)", () => {
  let db: PennyPlanDb;
  let order: string[];
  const doors = (): Partial<SignOutDeps> => ({
    stopSync: () => void order.push("stop sync"),
    prepare: async (d) => prepareSignOut(d),
    endServerSession: async () => {
      order.push("server sign-out");
      return "ended";
    },
    forgetGoogle: async () => undefined,
    restartSync: () => undefined,
  });

  beforeEach(async () => {
    db = await openTestDiary();
    await bindOwner(db, "user-ada");
    order = [];
    N.__setPermission({ status: "granted", canAskAgain: true });
  });
  afterEach(async () => {
    await db.close().catch(() => undefined);
  });

  it("startPush gives sign-out its hook; sign-out unregisters THIS install with the session, before the server sign-out and before the token is deleted", async () => {
    const stop = startPush(() => undefined);
    await syncPush("user-ada");
    const deviceId = store.get(INSTALL_ID_KEY);
    answer = (call) => {
      order.push(`${call.method} ${call.path} ${call.auth === "Bearer tok.sig" ? "with the session" : "WITHOUT the session"}`);
      return noContent();
    };
    (SecureStore.deleteItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === SESSION_KEY) order.push("delete token");
      store.delete(key);
    });

    await expect(signOut({ db, confirmUnsent: async () => true, deps: doors() })).resolves.toBe("signed-out");
    stop();

    expect(order).toEqual(["stop sync", "DELETE /v1/push/devices with the session", "server sign-out", "delete token"]);
    expect(pushCalls().at(-1)?.body).toEqual({ deviceId });
    expect(store.has(REGISTERED_KEY)).toBe(false); // the next person registers afresh
    expect(store.get(INSTALL_ID_KEY)).toBe(deviceId); // the install keeps its id
    (SecureStore.deleteItemAsync as jest.Mock).mockImplementation(async (key: string) => void store.delete(key));
  });

  it("the push service failing, offline, or the account already gone (401) never stops signing out", async () => {
    for (const fail of [() => new Response(JSON.stringify({ code: "X" }), { status: 500 }), () => new Response(JSON.stringify({ code: "UNAUTHORIZED" }), { status: 401 }), "offline"] as const) {
      setPushUnregister(unregisterForSignOut);
      await startSession("tok.sig");
      await setProfile("user-ada", "ada@example.com");
      await syncPush("user-ada", { force: true });
      answer = () => {
        if (fail === "offline") throw new TypeError("Network request failed");
        return fail();
      };
      await expect(signOut({ db, confirmUnsent: async () => true, deps: doors() })).resolves.toBe("signed-out");
      expect(getSession()).toEqual({ status: "signed-out" });
      expect(store.has(SESSION_KEY)).toBe(false);
      answer = noContent;
    }
  });

  it("never waits more than a few seconds for a weak signal", async () => {
    await syncPush("user-ada");
    jest.useFakeTimers();
    try {
      answer = () => new Promise<Response>(() => undefined); // never answers
      let done = false;
      const run = unregisterForSignOut().then(() => (done = true));
      await jest.advanceTimersByTimeAsync(UNREGISTER_TIMEOUT_MS - 1);
      expect(done).toBe(false);
      await jest.advanceTimersByTimeAsync(2);
      await run;
      expect(done).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it("nothing registered on this install: sign-out sends nothing about push", async () => {
    setPushUnregister(unregisterForSignOut);
    await signOut({ db, confirmUnsent: async () => true, deps: doors() });
    expect(pushCalls()).toEqual([]);
  });
});

describe("taps on a notice", () => {
  const DAILY = { url: "/app?sheet=add", deepLink: "pennyplan://add", kind: "DAILY_REMINDER", tag: "DAILY_REMINDER" };

  it("routes each kind the API sends to its screen, the Log a spend button to quick add, anything else to Home", () => {
    expect(hrefForNotification(DAILY)).toBe("/add");
    expect(hrefForNotification(DAILY, "log-spend")).toBe("/add");
    expect(hrefForNotification({ deepLink: "pennyplan://budgets" }, "log-spend")).toBe("/add"); // the button always means quick add
    expect(hrefForNotification({ deepLink: "pennyplan://budgets", url: "/app/budgets", kind: "OVERSPENDING_ALERT" })).toBe("/budgets");
    expect(hrefForNotification({ deepLink: "pennyplan://insights", kind: "WEEKLY_DIGEST" })).toBe("/insights");
    expect(hrefForNotification({ deepLink: "pennyplan://insights", kind: "MONTHLY_RECAP" })).toBe("/insights");
    expect(hrefForNotification({ deepLink: "pennyplan://debts", kind: "DEBT_DUE" })).toBe("/debts");
    expect(hrefForNotification({ deepLink: "pennyplan://settings/notifications", kind: "TEST" })).toBe("/settings/reminders");
    // older notices: the web path, then the kind
    expect(hrefForNotification({ url: "/app/budgets/debts" })).toBe("/debts");
    expect(hrefForNotification({ kind: "WEEKLY_DIGEST" })).toBe("/insights");
    expect(hrefForNotification({}, undefined, "log-spend")).toBe("/add");
    // never a place we did not choose
    expect(hrefForNotification({ deepLink: "pennyplan://settings/privacy?delete=1" })).toBe("/home");
    expect(hrefForNotification({ deepLink: "https://evil.example/x", url: "/app/../../x" })).toBe("/home");
    expect(hrefForNotification(null)).toBe("/home");
  });

  it("the tap that started the app (cold) is opened once and then cleared", async () => {
    N.__setLastResponse(N.__response(DAILY, undefined, "cold-1"));
    const taps: string[] = [];
    const stop = startPush((href) => taps.push(href));
    await new Promise((r) => setImmediate(r));
    N.__emitResponse(N.__response(DAILY, undefined, "cold-1")); // the same tap reaching the listener too
    stop();
    expect(taps).toEqual(["/add"]);
    expect(N.clearLastNotificationResponseAsync).toHaveBeenCalled();
  });

  it("a tap with the app open (warm) goes through the listener", async () => {
    const taps: string[] = [];
    const stop = startPush((href) => taps.push(href));
    N.__emitResponse(N.__response({ deepLink: "pennyplan://budgets" }, undefined, "w-1"));
    N.__emitResponse(N.__response(DAILY, "log-spend", "w-2"));
    stop();
    expect(taps).toEqual(["/budgets", "/add"]);
  });

  it("with the app open, a notice shows as a banner and in the list, with sound, never a badge", async () => {
    const stop = startPush(() => undefined);
    await expect(N.__handler()!.handleNotification({})).resolves.toEqual({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false });
    stop();
  });

  it("stop leaves nothing running: no listeners, no handler, no sign-out hook", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    const stop = startPush(() => undefined);
    await syncPush("user-ada");
    stop();
    expect(N.__listenerCounts()).toEqual({ token: 0, response: 0 });
    expect(N.__handler()).toBeNull();
    // the hook was taken back: a sign-out now sends nothing about push
    const db = await openTestDiary();
    await bindOwner(db, "user-ada");
    await signOut({ db, confirmUnsent: async () => true, deps: { stopSync: () => undefined, endServerSession: async () => "ended", forgetGoogle: async () => undefined } });
    await db.close();
    expect(pushCalls().map((c) => c.method)).toEqual(["PUT"]);
  });
});

describe("the channel's words", () => {
  it("follows the person's language", async () => {
    await ensureChannels("PCM");
    expect(N.setNotificationChannelAsync).toHaveBeenLastCalledWith("reminders", expect.objectContaining({ name: "Reminders" }));
    expect(N.setNotificationCategoryAsync).toHaveBeenLastCalledWith("log-spend", [expect.objectContaining({ buttonTitle: "Write wetin you spend" })]);
  });

  it.each(["YO", "IG", "HA"] as const)("in %s (no reviewed lines for it): English, never a blank", async (lang) => {
    await ensureChannels(lang);
    expect(N.setNotificationChannelAsync).toHaveBeenLastCalledWith("reminders", expect.objectContaining({ name: "Reminders" }));
    expect(N.setNotificationCategoryAsync).toHaveBeenLastCalledWith("log-spend", [expect.objectContaining({ buttonTitle: "Log a spend" })]);
  });
});
