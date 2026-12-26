import { compareVersions, fetchAppVersion, versionAdvice, type AppVersion } from "./app-version";

const answer = (update: AppVersion["update"], minimumVersion = "1.0.0", latestVersion = "1.2.0"): AppVersion => ({
  platform: "android",
  minimumVersion,
  latestVersion,
  storeUrl: "https://play.google.com/store/apps/details?id=ng.com.pennyplan.app",
  update,
});

describe("what the version answer means", () => {
  it("required blocks, available is a soft notice, none is nothing", () => {
    expect(versionAdvice(answer("required"), "0.9.0")).toBe("required");
    expect(versionAdvice(answer("available"), "1.1.0")).toBe("available");
    expect(versionAdvice(answer("none"), "1.2.0")).toBe("ok");
  });

  it("no answer (still asking, failed, or no signal) always lets the app open", () => {
    expect(versionAdvice(undefined, "0.1.0")).toBe("ok");
    expect(versionAdvice(null, "0.1.0")).toBe("ok");
  });

  it("when the API could not judge (no version sent), compares the numbers itself", () => {
    expect(versionAdvice(answer(null, "1.0.0", "1.2.0"), "0.9.9")).toBe("required");
    expect(versionAdvice(answer(null, "1.0.0", "1.2.0"), "1.1.0")).toBe("available");
    expect(versionAdvice(answer(null, "1.0.0", "1.2.0"), null)).toBe("ok");
  });

  it("compares versions as numbers", () => {
    expect(compareVersions("1.10.0", "1.9.0")).toBe(1);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
    expect(compareVersions("0.9.9", "1.0.0")).toBe(-1);
  });
});

describe("GET /v1/app/version", () => {
  const original = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = original;
  });

  it("asks for android with this build's version", async () => {
    let url = "";
    globalThis.fetch = (async (request: Request) => {
      url = request.url;
      return new Response(JSON.stringify(answer("none")), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    await fetchAppVersion("0.1.0");
    expect(url).toBe("https://api.test/v1/app/version?platform=android&current=0.1.0");
  });

  it("no signal is an offline problem the hook treats as 'ok'", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
    await expect(fetchAppVersion("0.1.0")).rejects.toMatchObject({ offline: true });
  });
});
