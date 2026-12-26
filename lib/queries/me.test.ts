import { QueryClient } from "@tanstack/react-query";

import { ApiProblem } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

import { meQuery } from "./me";

const stubFetch = (respond: (request: Request) => Promise<Response>) => {
  const original = globalThis.fetch;
  globalThis.fetch = respond as typeof fetch;
  return () => (globalThis.fetch = original);
};

describe("GET /v1/me", () => {
  it("is cached under keys.me and returns the person", async () => {
    const restore = stubFetch(async (request) => {
      expect(new URL(request.url).pathname).toBe("/v1/me");
      return new Response(JSON.stringify({ id: "u1", name: "Ada" }), { status: 200, headers: { "content-type": "application/json" } });
    });
    const client = new QueryClient();
    try {
      const me = await client.fetchQuery(meQuery);
      expect(me).toMatchObject({ id: "u1", name: "Ada" });
      expect(client.getQueryData(keys.me)).toMatchObject({ id: "u1" });
    } finally {
      restore();
      client.clear();
    }
  });

  it("an expired sign-in comes back as an ApiProblem the screen can act on", async () => {
    const restore = stubFetch(async () => new Response(JSON.stringify({ code: "SESSION_EXPIRED", message: "x" }), { status: 401, headers: { "content-type": "application/json" } }));
    try {
      await expect(meQuery.queryFn()).rejects.toMatchObject({ status: 401, code: "SESSION_EXPIRED" });
      await expect(meQuery.queryFn()).rejects.toBeInstanceOf(ApiProblem);
    } finally {
      restore();
    }
  });

  it("no signal is an offline ApiProblem, not a crash", async () => {
    const restore = stubFetch(async () => {
      throw new TypeError("Network request failed");
    });
    try {
      await expect(meQuery.queryFn()).rejects.toMatchObject({ offline: true });
    } finally {
      restore();
    }
  });
});
