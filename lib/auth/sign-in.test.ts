import * as SecureStore from "expo-secure-store";
import { GoogleSignin } from "@react-native-google-signin/google-signin";

import { getSession, resetSessionForTests } from "./session";
import { signInWithEmailLink, signInWithGoogle } from "./sign-in";
import { SESSION_KEY } from "./token-store";

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const signIn = GoogleSignin.signIn as jest.Mock;
const original = globalThis.fetch;
const before = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

beforeEach(() => {
  store.clear();
  resetSessionForTests();
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = "web-client.apps.googleusercontent.com";
});
afterEach(() => {
  globalThis.fetch = original;
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = before;
});

/** A tiny API: sign-in routes answer with set-auth-token; GET /v1/me answers only with that Bearer token. */
function api(signed = "sess.sig") {
  const calls: string[] = [];
  globalThis.fetch = (async (input: string | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.url;
    const auth = typeof input === "string" ? (init?.headers as Record<string, string>)?.authorization : input.headers.get("authorization");
    calls.push(new URL(url).pathname);
    if (url.includes("/v1/auth/")) return new Response(JSON.stringify({ token: "bare" }), { status: 200, headers: { "content-type": "application/json", "set-auth-token": signed } });
    if (url.endsWith("/v1/me")) {
      if (auth !== `Bearer ${signed}`) return new Response(JSON.stringify({ code: "UNAUTHORIZED" }), { status: 401, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({ id: "user-ada", email: "ada@example.com", name: "Ada", language: "EN", incomePattern: null, onboardedAt: null }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response(null, { status: 404 });
  }) as typeof fetch;
  return calls;
}

describe("Google sign-in (the phone's account sheet)", () => {
  it("closing the sheet is 'cancelled': calm, no session, nothing sent", async () => {
    const calls = api();
    signIn.mockResolvedValueOnce({ type: "cancelled", data: null });
    expect(await signInWithGoogle()).toEqual({ ok: false, reason: "cancelled" });
    expect(calls).toEqual([]);
    expect(getSession().status).toBe("loading");
    expect(store.has(SESSION_KEY)).toBe(false);
  });

  it("the older 'cancelled' error code is also calm", async () => {
    signIn.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "SIGN_IN_CANCELLED" }));
    expect(await signInWithGoogle()).toEqual({ ok: false, reason: "cancelled" });
  });

  it("no web client id in this build: 'unavailable' (offer the email link), the sheet never opens", async () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = "";
    signIn.mockClear();
    expect(await signInWithGoogle()).toEqual({ ok: false, reason: "unavailable" });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("a Google ID token becomes a session, then GET /v1/me says whose it is", async () => {
    const calls = api();
    signIn.mockResolvedValueOnce({ type: "success", data: { idToken: "google-id", user: {} } });
    expect(await signInWithGoogle()).toEqual({ ok: true });
    expect(GoogleSignin.configure).toHaveBeenCalledWith(expect.objectContaining({ webClientId: "web-client.apps.googleusercontent.com" }));
    expect(calls).toEqual(["/v1/auth/sign-in/social", "/v1/me"]);
    expect(getSession()).toEqual({ status: "signed-in", token: "sess.sig", userId: "user-ada", email: "ada@example.com" });
  });
});

describe("the email link", () => {
  it("keeps the token at once, so a used-up link is never wasted when /v1/me has no signal", async () => {
    api();
    const ok = globalThis.fetch;
    globalThis.fetch = (async (input: string | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.endsWith("/v1/me")) throw new TypeError("Network request failed");
      return ok(input as never, init);
    }) as typeof fetch;
    expect(await signInWithEmailLink("link-1")).toEqual({ ok: false, reason: "finishing" });
    expect(getSession()).toMatchObject({ status: "signed-in", token: "sess.sig", userId: null });
    expect(JSON.parse(store.get(SESSION_KEY)!).token).toBe("sess.sig");
  });
});
