// One shape per query key: Activity, Settings, Home and quick add all read GET /v1/accounts and GET /v1/categories, and
// whichever screen loads first must not fill the shared cache in a shape the others cannot use. Each case loads one screen's
// hook, then another's, in ONE QueryClient (as in the app), and checks each gets exactly what it needs.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { resetSessionForTests, setProfile, startSession } from "@/lib/auth/session";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { bindOwner } from "@/lib/offline-sync/owner";
import { createQueryClient } from "@/lib/query/client";
import { openTestDiary } from "@/test/diary";

let mockDb: PennyPlanDb;
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: () => Promise.resolve(mockDb) }));

/* eslint-disable import/first */
import { useAccountNames, useCategoryNames } from "./activity";
import { useAccountList, useCategories } from "./add-lists";
import { useMoneyPlaces } from "./settings";
/* eslint-enable import/first */

const CATEGORIES = [
  { id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 1 },
  { id: "cat_food_rice", name: "Rice", kind: "EXPENSE", parentId: "cat_food", icon: null, isDefault: false, sortOrder: 2 },
];
const OPAY = { id: "acc_opay", name: "OPay", type: "WALLET", openingBalanceKobo: 12_000, archivedAt: null, createdAt: "2026-01-01T00:00:00.000Z" };
const OLD = { id: "acc_old", name: "Old bank", type: "BANK", openingBalanceKobo: null, archivedAt: "2026-02-01T00:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z" };

const realFetch = globalThis.fetch;
let gets: string[] = [];
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
beforeAll(() => {
  globalThis.fetch = (async (request: Request) => {
    const path = new URL(request.url).pathname;
    gets.push(path);
    if (path === "/v1/categories") return json(CATEGORIES);
    if (path === "/v1/accounts") return json([OPAY, OLD]);
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const clients: QueryClient[] = [];
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

beforeEach(async () => {
  gets = [];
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

/** Settings lists the places in use, each with its kind and starting amount. */
async function expectSettingsPlaces() {
  const places = await renderHook(() => useMoneyPlaces(), { wrapper });
  await waitFor(() => expect(places.result.current.data).toBeDefined());
  expect(places.result.current.data).toEqual([OPAY]);
}

/** Activity offers only the channels in use, but still names an archived one on an old entry. */
async function expectActivityNames() {
  const names = await renderHook(() => useAccountNames(), { wrapper });
  await waitFor(() => expect(names.result.current.nameOf("acc_old")).toBe("Old bank"));
  expect(names.result.current.list.map((a) => a.id)).toEqual(["acc_opay"]);
  expect(names.result.current.nameOf("acc_opay")).toBe("OPay");
}

describe("GET /v1/accounts: one cache entry, every screen gets its own view of it", () => {
  it("Activity's names first, then Settings' places", async () => {
    await expectActivityNames();
    await expectSettingsPlaces();
  });

  it("Settings' places first, then Activity's names", async () => {
    await expectSettingsPlaces();
    await expectActivityNames();
  });

  it("quick add's channels and Settings' places agree, either way round", async () => {
    const list = await renderHook(() => useAccountList(), { wrapper });
    await waitFor(() => expect(list.result.current.map((a) => a.id)).toEqual(["acc_opay"]));
    await expectSettingsPlaces();
    await expectActivityNames();
  });

  it("asks the API once for all three screens", async () => {
    await expectActivityNames();
    await expectSettingsPlaces();
    await renderHook(() => useAccountList(), { wrapper });
    expect(gets.filter((p) => p === "/v1/accounts")).toHaveLength(1);
  });
});

/** Quick add groups categories under their parent, so it needs parentId. */
async function expectQuickAddCategories() {
  const cats = await renderHook(() => useCategories(), { wrapper });
  await waitFor(() => expect(cats.result.current.ready).toBe(true));
  expect(cats.result.current.list).toEqual([
    { id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null },
    { id: "cat_food_rice", name: "Rice", kind: "EXPENSE", parentId: "cat_food" },
  ]);
}

async function expectActivityCategories() {
  const cats = await renderHook(() => useCategoryNames(), { wrapper });
  await waitFor(() => expect(cats.result.current.nameOf("cat_food_rice")).toBe("Rice"));
  expect(cats.result.current.list.map((c) => c.id)).toEqual(["cat_food", "cat_food_rice"]);
}

describe("GET /v1/categories: one cache entry, quick add keeps the parent grouping", () => {
  it("Activity's names first, then quick add", async () => {
    await expectActivityCategories();
    await expectQuickAddCategories();
  });

  it("quick add first, then Activity's names", async () => {
    await expectQuickAddCategories();
    await expectActivityCategories();
  });
});
