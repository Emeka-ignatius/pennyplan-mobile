import { ApiProblem } from "@/lib/query/api";

import { createAccount, fetchBusinessState, readText, saveMe, saveToursSeen } from "./onboarding";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const seen: Request[] = [];
const stubFetch = (respond: (request: Request) => Response | Promise<Response>) => {
  const original = globalThis.fetch;
  globalThis.fetch = (async (request: Request) => {
    seen.push(request.clone());
    return respond(request);
  }) as typeof fetch;
  return () => (globalThis.fetch = original);
};
afterEach(() => (seen.length = 0));

describe("GET /v1/business, as setup reads it", () => {
  it("a business means available, with it", async () => {
    const restore = stubFetch(() => json(200, { name: "Ike's Kitchen", paused: false }));
    try {
      expect(await fetchBusinessState()).toMatchObject({ available: true, business: { name: "Ike's Kitchen" } });
    } finally {
      restore();
    }
  });
  it("404 'not turned on' means available but none yet (the question is asked)", async () => {
    const restore = stubFetch(() => json(404, { code: "NOT_FOUND", message: "x", details: { reason: "NOT_TURNED_ON" } }));
    try {
      expect(await fetchBusinessState()).toEqual({ available: true, business: null });
    } finally {
      restore();
    }
  });
  it("any other 404 means Business mode is off on this server (nobody is asked)", async () => {
    const restore = stubFetch(() => json(404, { code: "NOT_FOUND", message: "x" }));
    try {
      expect(await fetchBusinessState()).toEqual({ available: false, business: null });
    } finally {
      restore();
    }
  });
  it("no signal is not 'off': it throws, so nothing is decided on a guess", async () => {
    const restore = stubFetch(() => {
      throw new TypeError("Network request failed");
    });
    try {
      await expect(fetchBusinessState()).rejects.toBeInstanceOf(ApiProblem);
    } finally {
      restore();
    }
  });
});

describe("the writes", () => {
  it("PATCH /v1/me with exactly the changes", async () => {
    const restore = stubFetch(() => json(200, { id: "u1" }));
    try {
      await saveMe({ name: "Ada", language: "PCM", useFor: "PERSONAL" });
      await saveToursSeen(["home"]);
      expect(seen.map((r) => `${r.method} ${new URL(r.url).pathname}`)).toEqual(["PATCH /v1/me", "PATCH /v1/me"]);
      expect(await seen[0].json()).toEqual({ name: "Ada", language: "PCM", useFor: "PERSONAL" });
      expect(await seen[1].json()).toEqual({ toursSeen: ["home"] });
    } finally {
      restore();
    }
  });
  it("POST /v1/accounts and /v1/capture/text", async () => {
    const restore = stubFetch(() => json(200, { id: "x" }));
    try {
      await createAccount({ name: "OPay", type: "WALLET" });
      await readText("airtime 500");
      expect(seen.map((r) => new URL(r.url).pathname)).toEqual(["/v1/accounts", "/v1/capture/text"]);
      expect(await seen[1].json()).toEqual({ text: "airtime 500" });
    } finally {
      restore();
    }
  });
});
