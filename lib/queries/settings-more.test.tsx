// The wrappers behind Settings › Profile, Categories and WhatsApp: each endpoint once, the right method, path and body, the
// categories view taken from lookups.ts's ONE GET /v1/categories cache entry, and a change that reaches the names saved on the
// phone (lookups.ts stays their only writer), so quick add and Activity see a new name with no signal.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { resetSessionForTests, setProfile, startSession } from "@/lib/auth/session";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { loadLookups } from "@/lib/offline-sync/lookups";
import { bindOwner } from "@/lib/offline-sync/owner";
import { createQueryClient } from "@/lib/query/client";
import { openTestDiary } from "@/test/diary";

let mockDb: PennyPlanDb;
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: () => Promise.resolve(mockDb) }));

/* eslint-disable import/first */
import { useCategoryNames } from "./lookups";
import { createCategory, ownCount, refreshCategories, removeCategory, renameCategory, startWhatsAppLink, unlinkWhatsApp, updateName, useManagedCategories, whatsappLinkQuery } from "./settings";
/* eslint-enable import/first */

const cat = (id: string, name: string, isDefault: boolean, kind = "EXPENSE", parentId: string | null = null) => ({ id, name, kind, parentId, icon: null, isDefault, sortOrder: 1 });

let rows = [cat("cat_food", "Food", true), cat("cat_from_my_business", "From my business", true, "INCOME"), cat("c_gen", "Generator fuel", false)];
const calls: { method: string; path: string; body: unknown }[] = [];
const realFetch = globalThis.fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeAll(() => {
  globalThis.fetch = (async (request: Request) => {
    const path = new URL(request.url).pathname;
    const text = await request.text();
    calls.push({ method: request.method, path, body: text ? JSON.parse(text) : null });
    if (request.method === "GET" && path === "/v1/categories") return json(200, rows);
    if (path === "/v1/me") return json(200, { id: "user-ada", name: "Ada O." });
    if (path === "/v1/whatsapp/link") return json(200, { available: true, consent: true, linked: false, phoneMasked: null, pending: null });
    if (path.startsWith("/v1/categories")) return json(200, { ok: true });
    return json(404, {});
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const clients: QueryClient[] = [];
let client: QueryClient;
const wrapper = function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

beforeEach(async () => {
  calls.length = 0;
  rows = [cat("cat_food", "Food", true), cat("cat_from_my_business", "From my business", true, "INCOME"), cat("c_gen", "Generator fuel", false)];
  mockDb = await openTestDiary();
  await bindOwner(mockDb, "user-ada");
  resetSessionForTests();
  await startSession("tok.sig");
  await setProfile("user-ada", "ada@example.com");
  client = createQueryClient();
  clients.push(client);
});
afterEach(async () => {
  for (const c of clients.splice(0)) c.clear();
  resetSessionForTests();
  await mockDb.close().catch(() => undefined);
});

describe("categories", () => {
  it("Settings' list is a view of the one GET /v1/categories entry: built-in flag kept, 'From my business' left out, asked once", async () => {
    const settings = await renderHook(() => useManagedCategories(), { wrapper });
    await waitFor(() => expect(settings.result.current.data?.map((c) => c.id)).toEqual(["cat_food", "c_gen"]));
    const names = await renderHook(() => useCategoryNames(), { wrapper });
    await waitFor(() => expect(names.result.current.nameOf("c_gen")).toBe("Generator fuel"));
    expect(calls.filter((c) => c.path === "/v1/categories")).toHaveLength(1);
    expect(ownCount(settings.result.current.data ?? [])).toBe(1);
  });

  it("writes: POST, PATCH and DELETE with the right bodies", async () => {
    await createCategory({ name: "Data for work", kind: "EXPENSE", parentId: "cat_food" });
    await renameCategory("c_gen", "Diesel");
    await removeCategory("c_gen");
    expect(calls).toEqual([
      { method: "POST", path: "/v1/categories", body: { name: "Data for work", kind: "EXPENSE", parentId: "cat_food" } },
      { method: "PATCH", path: "/v1/categories/c_gen", body: { name: "Diesel" } },
      { method: "DELETE", path: "/v1/categories/c_gen", body: null },
    ]);
  });

  it("after a rename, refreshCategories reads again through lookups.ts: quick add's names and the copy on the phone both change", async () => {
    const names = await renderHook(() => useCategoryNames(), { wrapper });
    await waitFor(() => expect(names.result.current.nameOf("c_gen")).toBe("Generator fuel"));
    rows = rows.map((c) => (c.id === "c_gen" ? { ...c, name: "Diesel" } : c));
    await refreshCategories(client);
    await waitFor(() => expect(names.result.current.nameOf("c_gen")).toBe("Diesel"));
    await waitFor(async () => expect((await loadLookups(mockDb)).categories?.find((c) => c.id === "c_gen")?.name).toBe("Diesel"));
  });
});

describe("profile and WhatsApp", () => {
  it("the name goes through PATCH /v1/me with only the name", async () => {
    await expect(updateName("Ada O.")).resolves.toMatchObject({ name: "Ada O." });
    expect(calls).toEqual([{ method: "PATCH", path: "/v1/me", body: { name: "Ada O." } }]);
  });

  it("link and unlink: POST and DELETE /v1/whatsapp/link", async () => {
    await startWhatsAppLink();
    await unlinkWhatsApp();
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["POST /v1/whatsapp/link", "DELETE /v1/whatsapp/link"]);
  });

  it("reads again every few seconds only while a code is waiting", () => {
    const every = whatsappLinkQuery.refetchInterval;
    expect(every({ state: { data: { available: true, consent: true, linked: false, phoneMasked: null, pending: { code: "K7M4QX", expiresAt: "2026-12-28T20:15:00Z", openUrl: "https://wa.me/234?text=LINK" } } } })).toBe(3000);
    expect(every({ state: { data: { available: true, consent: true, linked: true, phoneMasked: "+234 ••• 5678", pending: null } } })).toBe(false);
    expect(every({ state: {} })).toBe(false);
  });
});
