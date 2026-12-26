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
  });
});
