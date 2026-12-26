import * as SecureStore from "expo-secure-store";

import { api, appHeadersMiddleware, unwrap } from "@/lib/query/api";

import { clearSession, getSession, getToken, getUserId, loadSession, markExpired, resetSessionForTests, setProfile, startSession } from "./session";
import { SESSION_KEY } from "./token-store";

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const TOKEN = "sess-abc.SIGNATUREsignature";

beforeEach(() => {
  store.clear();
  resetSessionForTests();
});

/** Every console line written while `run` runs, as one string. */
async function consoleDuring(run: () => Promise<unknown>): Promise<string> {
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => undefined));
  try {
    await run();
    return spies.flatMap((s) => s.mock.calls.flat().map((x) => (typeof x === "string" ? x : JSON.stringify(x)))).join("\n");
  } finally {
    spies.forEach((s) => s.mockRestore());
  }
}

describe("the session store", () => {
  it("starts signed out when nothing is stored", async () => {
    expect(getSession()).toEqual({ status: "loading" });
    await loadSession();
    expect(getSession()).toEqual({ status: "signed-out" });
    expect(getUserId()).toBeNull();
  });

  it("keeps the token ONLY in secure storage, and knows the user id synchronously after loading", async () => {
    await startSession(TOKEN);
    await setProfile("user-ada", "ada@example.com");
    expect(JSON.parse(store.get(SESSION_KEY)!)).toEqual({ token: TOKEN, userId: "user-ada", email: "ada@example.com" });
    resetSessionForTests(); // an app restart
    await loadSession();
    expect(getUserId()).toBe("user-ada");
    expect(getToken()).toBe(TOKEN);
  });

  it("a new token has no user until GET /v1/me answers (the diary is never claimed early)", async () => {
    await startSession(TOKEN);
    expect(getSession()).toMatchObject({ status: "signed-in", userId: null });
    expect(getUserId()).toBeNull();
  });

  it("an ended session drops the token at once but keeps who it was, for the 'Please sign in' screen", async () => {
    await startSession(TOKEN);
    await setProfile("user-ada", "ada@example.com");
    const done = markExpired();
    expect(getToken()).toBeNull(); // memory first: the next sync batch already sees nobody
    expect(getUserId()).toBeNull();
    await done;
    expect(getSession()).toEqual({ status: "expired", userId: "user-ada", email: "ada@example.com" });
    expect(JSON.parse(store.get(SESSION_KEY)!)).toEqual({ token: null, userId: "user-ada", email: "ada@example.com" });
    resetSessionForTests();
    await loadSession();
    expect(getSession().status).toBe("expired");
  });

  it("signing out deletes the stored record", async () => {
    await startSession(TOKEN);
    await clearSession();
    expect(store.has(SESSION_KEY)).toBe(false);
    expect(getSession()).toEqual({ status: "signed-out" });
  });

  it("never writes the token to the console, through every step", async () => {
    const written = await consoleDuring(async () => {
      await startSession(TOKEN);
      await setProfile("user-ada", "ada@example.com");
      await appHeadersMiddleware.onRequest!({ request: new Request("https://api.test/v1/me") } as never);
      await markExpired();
      await loadSession();
      await clearSession();
    });
    expect(written).not.toContain("sess-abc");
  });
});

describe("every API call carries the session", () => {
  const original = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = original;
  });

  it("adds Authorization: Bearer <token> while signed in, and nothing when signed out", async () => {
    await loadSession();
    let out = (await appHeadersMiddleware.onRequest!({ request: new Request("https://api.test/v1/me") } as never)) as Request;
    expect(out.headers.get("authorization")).toBeNull();
    await startSession(TOKEN);
    out = (await appHeadersMiddleware.onRequest!({ request: new Request("https://api.test/v1/me") } as never)) as Request;
    expect(out.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(out.headers.get("x-signup-source")).toBe("android-app");
  });

  it("a 401 for the current token ends the session (and keeps the person's id)", async () => {
    await startSession(TOKEN);
    await setProfile("user-ada", null);
    globalThis.fetch = (async () => new Response(JSON.stringify({ code: "SESSION_EXPIRED" }), { status: 401, headers: { "content-type": "application/json" } })) as typeof fetch;
    await expect(unwrap(api.GET("/v1/me"))).rejects.toMatchObject({ status: 401 });
    expect(getSession()).toMatchObject({ status: "expired", userId: "user-ada" });
  });

  it("a 401 for an OLDER token (a call still in flight) never ends a newer session", async () => {
    await startSession("old.token");
    const request = new Request("https://api.test/v1/me");
    const sent = (await appHeadersMiddleware.onRequest!({ request } as never)) as Request;
    await startSession(TOKEN); // signed in again meanwhile
    await appHeadersMiddleware.onResponse!({ request: sent, response: new Response(null, { status: 401 }) } as never);
    expect(getSession()).toMatchObject({ status: "signed-in", token: TOKEN });
  });
});
