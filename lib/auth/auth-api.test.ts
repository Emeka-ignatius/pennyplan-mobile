import { endServerSession, readAuthToken, requestEmailLink, signInWithGoogleIdToken, verifyEmailLink } from "./auth-api";

const SIGNED = "abcDEF123.c2lnbmF0dXJl";
const original = globalThis.fetch;
let seen: { url: string; init: RequestInit }[] = [];
function answer(respond: (url: string) => Response | Promise<Response>) {
  seen = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    return respond(url);
  }) as typeof fetch;
}
afterEach(() => {
  globalThis.fetch = original;
});
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

describe("set-auth-token, and only set-auth-token", () => {
  it("reads the signed token from the header exactly as sent", () => {
    expect(readAuthToken(new Response(null, { headers: { "set-auth-token": SIGNED } }))).toBe(SIGNED);
  });

  it("refuses a missing header, an unsigned value, and anything too long", () => {
    expect(readAuthToken(new Response(null))).toBeNull();
    expect(readAuthToken(new Response(null, { headers: { "set-auth-token": "bare-session-id" } }))).toBeNull();
    expect(readAuthToken(new Response(null, { headers: { "set-auth-token": `a.${"b".repeat(4100)}` } }))).toBeNull();
  });

  it("opening an email link uses the header, never body.token", async () => {
    answer(() => json({ token: "bare-session-id", user: { id: "auth-1" } }, 200, { "set-auth-token": SIGNED }));
    expect(await verifyEmailLink("link-1")).toEqual({ ok: true, token: SIGNED });
    expect(seen[0].url).toBe("https://api.test/v1/auth/magic-link/verify?token=link-1"); // no callbackURL: the answer is the session
  });

  it("an answer with only body.token is NOT a session", async () => {
    answer(() => json({ token: "bare-session-id", user: { id: "auth-1" } }));
    expect(await verifyEmailLink("link-1")).toEqual({ ok: false, reason: "expired" });
  });

  it("a used or old link (Better Auth redirects to its error address) reads as expired; no signal and too many tries are their own", async () => {
    answer(() => new Response("<html/>", { status: 404 }));
    expect(await verifyEmailLink("old")).toEqual({ ok: false, reason: "expired" });
    answer(() => new Response(null, { status: 429 }));
    expect(await verifyEmailLink("x")).toEqual({ ok: false, reason: "too-many" });
    globalThis.fetch = (async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
    expect(await verifyEmailLink("x")).toEqual({ ok: false, reason: "offline" });
  });
});

describe("the sign-in doors", () => {
  it("asks for an email link that comes back to the app", async () => {
    answer(() => json({ status: true }));
    expect(await requestEmailLink("ada@example.com")).toEqual({ ok: true });
    expect(seen[0].url).toBe("https://api.test/v1/auth/sign-in/magic-link");
    expect(JSON.parse(String(seen[0].init.body))).toEqual({ email: "ada@example.com", callbackURL: "pennyplan://auth/callback" });
    expect((seen[0].init.headers as Record<string, string>)["x-signup-source"]).toBe("android-app");
  });

  it("too many link requests say so", async () => {
    answer(() => json({ message: "Too many requests" }, 429));
    expect(await requestEmailLink("ada@example.com")).toEqual({ ok: false, reason: "too-many" });
  });

  it("sends Google's ID token as { provider, idToken: { token } } and takes the session from the header", async () => {
    answer(() => json({ redirect: false, token: "bare-session-id" }, 200, { "set-auth-token": SIGNED }));
    expect(await signInWithGoogleIdToken("google-id-token")).toEqual({ ok: true, token: SIGNED });
    expect(seen[0].url).toBe("https://api.test/v1/auth/sign-in/social");
    expect(JSON.parse(String(seen[0].init.body))).toEqual({ provider: "google", idToken: { token: "google-id-token" } });
  });

  it("never sends a cookie from any door (a leftover cookie made Better Auth refuse sign-in with 403, found on device Dec 2026)", async () => {
    answer(() => json({ status: true }, 200, { "set-auth-token": SIGNED }));
    await requestEmailLink("ada@example.com");
    await signInWithGoogleIdToken("google-id-token");
    await verifyEmailLink("link-token");
    await endServerSession(SIGNED);
    expect(seen).toHaveLength(4);
    for (const call of seen) expect(call.init.credentials).toBe("omit");
    // Never the `cache` option (React Native adds `_=<time>` to a GET address for it); the header says it instead.
    for (const call of seen) expect(call.init.cache).toBeUndefined();
    for (const call of seen) expect((call.init.headers as Record<string, string>)["Cache-Control"]).toBe("no-store");
  });

  it("signs out on the server with the Bearer header", async () => {
    answer(() => json({ success: true }));
    expect(await endServerSession(SIGNED)).toBe("ended");
    expect(seen[0].url).toBe("https://api.test/v1/auth/sign-out");
    expect((seen[0].init.headers as Record<string, string>).authorization).toBe(`Bearer ${SIGNED}`);
  });
});
