// The native upload helper: the same headers and problem shapes as the shared client, for voice notes and receipt photos.
const mockToken = { value: "tok-1" as string | null };
const mockMarkExpired = jest.fn(async () => undefined);
jest.mock("@/lib/auth/session", () => ({
  getToken: () => mockToken.value,
  markExpired: () => mockMarkExpired(),
}));

// eslint-disable-next-line import/first
import { apiUpload } from "./upload";

const realFetch = globalThis.fetch;
let fetchMock: jest.Mock;

const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

beforeEach(() => {
  mockToken.value = "tok-1";
  mockMarkExpired.mockClear();
  fetchMock = jest.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

describe("apiUpload", () => {
  it("posts the form to the API's own address with the app and sign-in headers, and returns the answer", async () => {
    fetchMock.mockResolvedValueOnce(json(201, { id: "cap-1" }));
    const form = new FormData();
    const out = await apiUpload<{ id: string }>("/v1/capture/voice", form);
    expect(out).toEqual({ id: "cap-1" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://api.test/v1/capture/voice");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(form);
    expect(init.headers["x-signup-source"]).toBe("android-app");
    expect(init.headers.Authorization).toBe("Bearer tok-1");
    expect(init.credentials).toBe("omit"); // never a cookie
    expect(init.cache).toBeUndefined(); // never the option: React Native adds `_=<time>` for it; the header says it
    expect((init.headers as Record<string, string>)["Cache-Control"]).toBe("no-store");
    // fetch must write the multipart boundary itself
    expect(Object.keys(init.headers).map((h) => h.toLowerCase())).not.toContain("content-type");
  });

  it("sends no sign-in header when nobody is signed in", async () => {
    mockToken.value = null;
    fetchMock.mockResolvedValueOnce(json(200, {}));
    await apiUpload("/v1/capture/receipt", new FormData());
    const init = fetchMock.mock.calls[0][1] as { headers: Record<string, string> };
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("a lost connection becomes an offline problem", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
    await expect(apiUpload("/v1/capture/voice", new FormData())).rejects.toMatchObject({ name: "ApiProblem", offline: true, status: 0 });
  });

  it("an API problem keeps its code and details (e.g. the reason a receipt could not be read)", async () => {
    fetchMock.mockResolvedValueOnce(json(422, { code: "UNPROCESSABLE", message: "x", details: { reason: "RECEIPT_UNREADABLE" } }));
    await expect(apiUpload("/v1/capture/receipt", new FormData())).rejects.toMatchObject({ status: 422, code: "UNPROCESSABLE", details: { reason: "RECEIPT_UNREADABLE" } });
    expect(mockMarkExpired).not.toHaveBeenCalled();
  });

  it("a 401 for the current token ends the session; one for an older token does not", async () => {
    fetchMock.mockResolvedValueOnce(json(401, { code: "UNAUTHORIZED" }));
    await expect(apiUpload("/v1/capture/voice", new FormData())).rejects.toMatchObject({ status: 401 });
    expect(mockMarkExpired).toHaveBeenCalledTimes(1);

    // the token changed while the upload was in flight: the newer session must survive
    fetchMock.mockImplementationOnce(async () => {
      mockToken.value = "tok-2";
      return json(401, {});
    });
    await expect(apiUpload("/v1/capture/voice", new FormData())).rejects.toMatchObject({ status: 401 });
    expect(mockMarkExpired).toHaveBeenCalledTimes(1);
  });
});
