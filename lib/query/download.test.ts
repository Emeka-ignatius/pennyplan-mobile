// The native twin of the web's apiDownload: same headers as every API call, the same problem shape, the file name from
// the server, and a 401 for the current sign-in ends the session like any other call.
jest.mock("expo-file-system", () => ({ Directory: { pickDirectoryAsync: jest.fn() } }));

/* eslint-disable import/first */
import { getSession, resetSessionForTests, setProfile, startSession } from "@/lib/auth/session";

import { ApiProblem } from "./api";
import { downloadFile, saveToPhone, type DownloadedFile } from "./download";
/* eslint-enable import/first */

const original = globalThis.fetch;
let seen: { url: string; headers: Record<string, string>; credentials?: RequestCredentials; cache?: RequestCache }[];

const respond = (response: () => Response | Promise<Response>) => {
  seen = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    seen.push({ url, headers: init?.headers as Record<string, string>, credentials: init?.credentials, cache: init?.cache });
    return response();
  }) as typeof fetch;
};

beforeEach(async () => {
  resetSessionForTests();
  await startSession("tok.sig");
  await setProfile("user-ada", "ada@example.com");
});
afterEach(() => {
  globalThis.fetch = original;
});

describe("downloadFile", () => {
  it("sends the sign-in and the app's header, and keeps the server's file name and type", async () => {
    respond(() => new Response("date,amount\n2026-12-01,300", { status: 200, headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="pennyplan-entries.csv"' } }));
    const file = await downloadFile("/v1/me/export?format=csv");
    expect(seen[0].url).toBe("https://api.test/v1/me/export?format=csv");
    expect(seen[0].headers).toMatchObject({ Authorization: "Bearer tok.sig", "x-signup-source": "android-app", "Cache-Control": "no-store" });
    expect(seen[0].cache).toBeUndefined(); // never the option: React Native adds `_=<time>` to a GET address for it
    expect(seen[0].credentials).toBe("omit");
    expect(file.filename).toBe("pennyplan-entries.csv");
    expect(file.mimeType).toBe("text/csv");
    expect(new TextDecoder().decode(file.bytes)).toBe("date,amount\n2026-12-01,300");
  });

  it("with no file name from the server, names it after the path", async () => {
    respond(() => new Response("{}", { status: 200 }));
    expect((await downloadFile("/v1/me/export?format=json")).filename).toBe("export");
  });

  it("no signal is an offline problem, not a crash", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
    await expect(downloadFile("/v1/me/export?format=csv")).rejects.toMatchObject({ offline: true });
  });

  it("a refusal comes back as an ApiProblem with the server's code", async () => {
    respond(() => new Response(JSON.stringify({ code: "RATE_LIMITED", message: "x" }), { status: 429 }));
    const problem = await downloadFile("/v1/me/export?format=csv").catch((e: unknown) => e);
    expect(problem).toBeInstanceOf(ApiProblem);
    expect(problem).toMatchObject({ status: 429, code: "RATE_LIMITED" });
    expect(getSession().status).toBe("signed-in");
  });

  it("a 401 for the current sign-in ends the session (the outbox is never touched here)", async () => {
    respond(() => new Response(JSON.stringify({ code: "UNAUTHORIZED" }), { status: 401 }));
    await expect(downloadFile("/v1/me/export?format=csv")).rejects.toMatchObject({ status: 401 });
    expect(getSession()).toMatchObject({ status: "expired", userId: "user-ada" });
  });
});

describe("saveToPhone", () => {
  const file: DownloadedFile = { bytes: new Uint8Array([1, 2, 3]), filename: "pennyplan-entries.csv", mimeType: "text/csv" };

  it("writes the file into the folder the person picked, with its name and type", async () => {
    const write = jest.fn(async () => undefined);
    const createFile = jest.fn(() => ({ write }));
    const result = await saveToPhone(file, { pickFolder: async () => ({ createFile }) as never });
    expect(result).toBe("saved");
    expect(createFile).toHaveBeenCalledWith("pennyplan-entries.csv", "text/csv");
    expect(write).toHaveBeenCalledWith(file.bytes);
  });

  it("closing the picker is a choice, not a problem", async () => {
    await expect(
      saveToPhone(file, {
        pickFolder: async () => {
          throw new Error("cancelled");
        },
      }),
    ).resolves.toBe("cancelled");
  });
});
