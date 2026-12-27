// Quick add's lists with no signal: they read the ONE copy of the names the phone keeps (lib/offline-sync/lookups.ts), and the
// channel used last goes through the same owner check. Nothing in lib/queries writes the phone's meta table itself.
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import type { ReactNode } from "react";

import { resetSessionForTests, setProfile, startSession } from "@/lib/auth/session";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { loadLastAccount, saveLookups } from "@/lib/offline-sync/lookups";
import { bindOwner } from "@/lib/offline-sync/owner";
import { createQueryClient } from "@/lib/query/client";
import { openTestDiary } from "@/test/diary";

let mockDb: PennyPlanDb;
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: () => Promise.resolve(mockDb) }));

// eslint-disable-next-line import/first
import { lastAccountQuery, rememberAccount, useAccountList, useCategories } from "./add-lists";

const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = (async () => {
    throw new TypeError("Network request failed"); // no signal for the whole file
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const clients: QueryClient[] = [];
const wrapper = () => {
  const client = createQueryClient();
  clients.push(client);
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
};

beforeEach(async () => {
  mockDb = await openTestDiary();
  await bindOwner(mockDb, "user-ada");
  resetSessionForTests();
  await startSession("tok.sig");
  await setProfile("user-ada", "ada@example.com");
});
afterEach(async () => {
  for (const c of clients.splice(0)) c.clear();
  resetSessionForTests();
  await mockDb.close().catch(() => undefined);
});

describe("quick add with no signal", () => {
  it("offers the categories (with their parent) and channels the phone saved through lookups", async () => {
    await saveLookups(mockDb, "user-ada", {
      categories: [
        { id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null },
        { id: "cat_rice", name: "Rice", kind: "EXPENSE", parentId: "cat_food" },
      ],
      accounts: [
        { id: "acc_opay", name: "OPay", archived: false },
        { id: "acc_old", name: "Old bank", archived: true },
      ],
    });
    const cats = await renderHook(() => useCategories(), { wrapper: wrapper() });
    await waitFor(() => expect(cats.result.current.ready).toBe(true));
    expect(cats.result.current.list).toEqual([
      { id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null },
      { id: "cat_rice", name: "Rice", kind: "EXPENSE", parentId: "cat_food" },
    ]);
    const accs = await renderHook(() => useAccountList(), { wrapper: wrapper() });
    await waitFor(() => expect(accs.result.current.map((a) => a.id)).toEqual(["acc_opay"])); // archived never offered
  });

  it("starts from the channel used last, kept only for the phone's owner", async () => {
    await rememberAccount("acc_opay");
    expect(await loadLastAccount(mockDb)).toBe("acc_opay");
    const last = await renderHook(() => useQuery(lastAccountQuery), { wrapper: wrapper() });
    await waitFor(() => expect(last.result.current.data).toBe("acc_opay"));

    resetSessionForTests();
    await startSession("tok.sig");
    await setProfile("user-tunde", "tunde@example.com"); // someone else signed in, the phone still holds Ada's diary
    await rememberAccount("acc_tunde");
    expect(await loadLastAccount(mockDb)).toBe("acc_opay");
  });
});

describe("one writer of the phone's names", () => {
  it("nothing in lib/queries reads or writes the meta table itself (lib/offline-sync/lookups.ts does)", () => {
    const dir = __dirname;
    const offenders = readdirSync(dir)
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
      .filter((f) => {
        const src = readFileSync(join(dir, f), "utf8");
        return /\bmeta\s*\.\s*(put|get)\b/.test(src) || /import\s*\{[^}]*\bmeta\b[^}]*\}\s*from\s*["']@\/lib\/offline-sync\/db["']/.test(src);
      });
    expect(offenders).toEqual([]);
  });
});
