import { friendlyError } from "@/lib/messages/messages";

import { api, ApiProblem, appHeadersMiddleware, SIGNUP_SOURCE, SIGNUP_SOURCE_HEADER, unwrap } from "./api";

const response = (status: number) => ({ ok: status >= 200 && status < 300, status }) as Response;

describe("unwrap", () => {
  it("returns the data of a good call", async () => {
    expect(await unwrap(Promise.resolve({ data: { id: "x" }, response: response(200) }))).toEqual({ id: "x" });
  });

  it("lets an empty 204 through", async () => {
    expect(await unwrap(Promise.resolve({ response: response(204) }))).toBeUndefined();
  });

  it("turns an API error into an ApiProblem carrying its code and words", async () => {
    const call = unwrap(Promise.resolve({ error: { code: "BAD_REQUEST", message: "x", details: ["amountKobo: must be greater than zero"] }, response: response(400) }));
    await expect(call).rejects.toMatchObject({ name: "ApiProblem", status: 400, code: "BAD_REQUEST", details: ["amountKobo: must be greater than zero"] });
  });

  it("turns a lost connection into an offline ApiProblem (React Native's fetch throws 'Network request failed')", async () => {
    await expect(unwrap(Promise.reject(new TypeError("Network request failed")))).rejects.toMatchObject({ offline: true, status: 0 });
  });

  it("copes with an error body it does not recognise", async () => {
    await expect(unwrap(Promise.resolve({ response: response(502) }))).rejects.toMatchObject({ status: 502 });
  });
});

describe("ApiProblem feeds the kind-words catalogue directly", () => {
  it("offline reads as calm, and a sign-in problem offers the button", () => {
    expect(friendlyError(new ApiProblem({ status: 0, offline: true })).title).toBe("No connection right now");
    expect(friendlyError(new ApiProblem({ status: 401, code: "SESSION_EXPIRED" })).next).toBe("sign-in");
  });
});

describe("what every call sends", () => {
  it("says it comes from the Android app, and adds no sign-in header until M5 fills the hook", async () => {
    const request = new Request("https://api.test/v1/me");
    const out = (await appHeadersMiddleware.onRequest!({ request } as never)) as Request;
    expect(out.headers.get(SIGNUP_SOURCE_HEADER)).toBe(SIGNUP_SOURCE);
    expect(SIGNUP_SOURCE).toBe("android-app");
    expect(out.headers.get("authorization")).toBeNull();
  });

  it("calls the API directly at EXPO_PUBLIC_API_URL + /v1, with the app's header", async () => {
    const seen: Request[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: Request) => {
      seen.push(input);
      return new Response(JSON.stringify({ id: "u1" }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    try {
      await unwrap(api.GET("/v1/me"));
    } finally {
      globalThis.fetch = original;
    }
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe("https://api.test/v1/me");
    expect(seen[0].headers.get(SIGNUP_SOURCE_HEADER)).toBe("android-app");
    // Never a cookie: Expo's fetch sends stored cookies unless told "omit", and a cookie makes Better Auth demand an Origin (403).
    expect(seen[0].credentials).toBe("omit");
    // Never from a cache, said as a header: React Native turns `cache: "no-store"` into `_=<time>` on a GET address, which
    // the API's strict query checks refuse (Insights, Dec 2026).
    expect(seen[0].headers.get("cache-control")).toBe("no-store");
    expect(seen[0].cache).not.toBe("no-store");
  });

  it("works when fetch answers with a Response that is not the global class (Expo's fetch on a real phone)", async () => {
    // On the phone, Expo's fetch returns its own Response class, so `instanceof Response` is false. The middleware must
    // never hand the response back, or openapi-fetch throws and every call reads as "no connection" (found on device, Dec 2026).
    const body = JSON.stringify({ id: "u1" });
    const foreign = {
      ok: true,
      status: 200,
      statusText: "OK",
      headers: new Headers({ "content-type": "application/json", "content-length": String(body.length) }),
      body: {},
      json: async () => JSON.parse(body) as unknown,
      text: async () => body,
      clone() {
        return this;
      },
    };
    expect(foreign instanceof Response).toBe(false);
    const original = globalThis.fetch;
    globalThis.fetch = (async () => foreign) as unknown as typeof fetch;
    try {
      expect(await unwrap(api.GET("/v1/me"))).toEqual({ id: "u1" });
    } finally {
      globalThis.fetch = original;
    }
  });

  it("only reads the response: it never returns one (a returned value would replace it)", async () => {
    for (const status of [200, 401]) {
      const out = await appHeadersMiddleware.onResponse!({ request: new Request("https://api.test/v1/me"), response: new Response(null, { status }) } as never);
      expect(out).toBeUndefined();
    }
  });
});
