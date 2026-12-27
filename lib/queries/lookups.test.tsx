// Category and channel names with no signal: the API's answer when it comes (and saved on the phone), the saved copy when not.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { resetSessionForTests, setProfile, startSession } from "@/lib/auth/session";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { loadLookups, saveLookups } from "@/lib/offline-sync/lookups";
import { bindOwner } from "@/lib/offline-sync/owner";
import { createQueryClient } from "@/lib/query/client";
import { openTestDiary } from "@/test/diary";

let mockDb: PennyPlanDb;
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: () => Promise.resolve(mockDb) }));

// eslint-disable-next-line import/first
import { useAccountNames, useCategoryNames } from "./lookups";

const CATEGORIES = [
  { id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 1 },
  { id: "cat_from_my_business", name: "From my business", kind: "INCOME", parentId: null, icon: null, isDefault: true, sortOrder: 2 },
];
const ACCOUNTS = [
  { id: "acc_opay", name: "OPay", type: "WALLET", openingBalanceKobo: 12_000, archivedAt: null, createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "acc_old", name: "Old bank", type: "BANK", openingBalanceKobo: null, archivedAt: "2026-02-01T00:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z" },
];

let online = true;
const realFetch = globalThis.fetch;
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
beforeAll(() => {
  globalThis.fetch = (async (request: Request) => {
    if (!online) throw new TypeError("Network request failed");
    const path = new URL(request.url).pathname;
    if (path === "/v1/categories") return json(CATEGORIES);
    if (path === "/v1/accounts") return json(ACCOUNTS);
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

beforeEach(async () => {
  online = true;
  mockDb = await openTestDiary();
  await bindOwner(mockDb, "user-ada");
  resetSessionForTests();
  await startSession("tok.sig");
  await setProfile("user-ada", "ada@example.com");
});
afterEach(async () => {
  for (const client of clients.splice(0)) client.clear(); // no cache timers left running after the file
  resetSessionForTests();
  await mockDb.close().catch(() => undefined);
});

const clients: QueryClient[] = [];
const wrapper = () => {
  const client = createQueryClient();
  clients.push(client);
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
};

describe("names for the screens", () => {
  it("online: the API's names, saved on the phone for later (names only, never balances)", async () => {
    const cats = await renderHook(() => useCategoryNames(), { wrapper: wrapper() });
    await waitFor(() => expect(cats.result.current.nameOf("cat_food")).toBe("Food"));
    expect(cats.result.current.list.map((c) => c.id)).toEqual(["cat_food"]); // "From my business" named, never offered
    expect(cats.result.current.nameOf("cat_from_my_business")).toBe("From my business");
    const accs = await renderHook(() => useAccountNames(), { wrapper: wrapper() });
    await waitFor(() => expect(accs.result.current.nameOf("acc_old")).toBe("Old bank"));
    expect(accs.result.current.list).toEqual([{ id: "acc_opay", name: "OPay", archived: false }]);
    await waitFor(async () =>
      expect(await loadLookups(mockDb)).toEqual({
        categories: [
          { id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null },
          { id: "cat_from_my_business", name: "From my business", kind: "INCOME", parentId: null },
        ],
        accounts: [
          { id: "acc_opay", name: "OPay", archived: false },
          { id: "acc_old", name: "Old bank", archived: true },
        ],
      }),
    );
  });

  it("offline: the saved copy, in the same shape", async () => {
    await saveLookups(mockDb, "user-ada", { categories: [{ id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null }], accounts: [{ id: "acc_opay", name: "OPay", archived: false }] });
    online = false;
    const cats = await renderHook(() => useCategoryNames(), { wrapper: wrapper() });
    await waitFor(() => expect(cats.result.current.nameOf("cat_food")).toBe("Food"));
    const accs = await renderHook(() => useAccountNames(), { wrapper: wrapper() });
    await waitFor(() => expect(accs.result.current.list).toEqual([{ id: "acc_opay", name: "OPay", archived: false }]));
  });

  it("offline with nothing saved: no names yet (rows fall back to their note), and nothing breaks", async () => {
    online = false;
    const cats = await renderHook(() => useCategoryNames(), { wrapper: wrapper() });
    await new Promise((r) => setTimeout(r, 50));
    expect(cats.result.current.list).toEqual([]);
    expect(cats.result.current.nameOf("cat_food")).toBeNull();
  });

  it("never saves names onto a phone that holds another person's diary", async () => {
    resetSessionForTests();
    await startSession("tok.sig");
    await setProfile("user-tunde", "tunde@example.com");
    const cats = await renderHook(() => useCategoryNames(), { wrapper: wrapper() });
    await waitFor(() => expect(cats.result.current.nameOf("cat_food")).toBe("Food"));
    expect(await loadLookups(mockDb)).toEqual({ categories: null, accounts: null });
  });
});
