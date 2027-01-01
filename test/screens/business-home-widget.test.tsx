// The Business Home's hook-in for the home-screen widget: the figures it shows ("Today · sold", "Profit this month") become
// the widget's snapshot, business side, and the widgets are redrawn. Real queries against a fake API, a real SQLite diary.
import { render, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";
import { requestWidgetUpdate } from "react-native-android-widget";

import { BusinessHome } from "@/components/business/business-home";
import { businessNativeCopyEnglish as W } from "@/lib/messages-native/business-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry, type NewEntry } from "@/lib/offline-sync/outbox";
import { SNAPSHOT_KEY } from "@/lib/widget/snapshot";
import { openTestDiary } from "@/test/diary";

import { fakeApi, goodDay, ME, settleScreens, wrap } from "./home-harness";

const mockApi = fakeApi();
const mockDiary: { db: PennyPlanDb | null } = { db: null };
jest.mock("@/lib/offline-sync/runtime", () => ({
  getDb: async () => mockDiary.db,
  subscribeNetwork: (cb: (v: boolean) => void) => {
    cb(true);
    return () => undefined;
  },
  sendNow: jest.fn(async () => ({ state: "offline", pending: 0 })),
  startOfflineSync: jest.fn(() => () => undefined),
}));
const mockFocus = { focused: true };
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    // the Business Home in front (focused) or covered by another screen
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(() => (mockFocus.focused ? cb() : undefined), [cb]),
    useLocalSearchParams: () => ({}),
    usePathname: () => "/business",
  };
});
const mockKv = new Map<string, string>();
jest.mock("expo-sqlite/kv-store", () => ({
  Storage: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => void mockKv.set(k, v), removeItemSync: (k: string) => void mockKv.delete(k) },
}));

const BUSINESS = { name: "Ike's Kitchen", startedOn: "2026-11-01", openingCashKobo: null, paused: false, sells: "FOOD", createdAt: "2026-11-01T08:00:00.000Z" };

const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = mockApi.fetch as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});
beforeEach(async () => {
  for (const k of Object.keys(mockApi.routes)) delete mockApi.routes[k];
  mockDiary.db = await openTestDiary();
  mockKv.clear();
  mockFocus.focused = true;
  (requestWidgetUpdate as jest.Mock).mockClear();
  goodDay(mockApi);
  mockApi.routes["GET /v1/me"] = () => ({ status: 200, body: { ...ME, useFor: "BUSINESS", toursSeen: ["home", "business"] } });
  mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: BUSINESS });
  jest.replaceProperty(Platform, "OS", "android");
});
afterEach(async () => {
  jest.restoreAllMocks();
  await settleScreens();
  await mockDiary.db?.close().catch(() => undefined);
});

const earlierThisMonth = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 30).toISOString();
};
const add = (e: Partial<NewEntry> & Pick<NewEntry, "businessKind" | "amountKobo">) =>
  createEntry(mockDiary.db!, { type: e.businessKind === "SALE" || e.businessKind === "CAPITAL_IN" ? "INCOME" : "EXPENSE", occurredAt: new Date().toISOString(), note: "", businessCategory: null, ...e });

describe("Business Home and the widget", () => {
  it("writes the figures Business Home shows (entries still waiting to send counted), never the name or an item, and redraws both widgets", async () => {
    // all of these are still in the outbox (nothing has been sent): Business Home counts them, and so does the widget
    await add({ businessKind: "SALE", amountKobo: 9_334_750, note: "jollof trays" });
    await add({ businessKind: "COST", businessCategory: "STOCK", amountKobo: 1_000_000, note: "rice", occurredAt: new Date().toISOString() });
    await add({ businessKind: "SALE", amountKobo: 500_000, note: "drinks", occurredAt: earlierThisMonth() });
    await render(wrap(<BusinessHome />));
    expect(await screen.findByText(W.todaySold("₦93,347.50"))).toBeTruthy();
    const hero = (await screen.findByTestId("biz-hero-amount")).props.children as string;
    await waitFor(() => expect(mockKv.get(SNAPSHOT_KEY)).toBeTruthy());
    const snapshot = JSON.parse(mockKv.get(SNAPSHOT_KEY)!);
    expect(snapshot).toMatchObject({ v: 2, side: "business", soldTodayKobo: 9_334_750, profitMonthKobo: 8_834_750 });
    expect(hero).toBe("₦88,347.50"); // the same profit as the hero
    expect(Object.keys(snapshot).sort()).toEqual(["profitMonthKobo", "side", "soldTodayKobo", "updatedAt", "userId", "v"]);
    expect(JSON.stringify(snapshot)).not.toMatch(/Ike|Kitchen|jollof|rice|drinks|Ada|ada@/);
    await waitFor(() => expect((requestWidgetUpdate as jest.Mock).mock.calls.map((c) => c[0].widgetName)).toEqual(expect.arrayContaining(["SafeToSpend", "LogSpend"])));
  });

  it("writes nothing while it is not the screen in front (the personal Home keeps the widget)", async () => {
    mockFocus.focused = false;
    await add({ businessKind: "SALE", amountKobo: 9_334_750 });
    await render(wrap(<BusinessHome />));
    expect(await screen.findByTestId("biz-hero-amount")).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(mockKv.has(SNAPSHOT_KEY)).toBe(false);
  });

  it("writes nothing for a business turned off", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: { ...BUSINESS, paused: true } });
    await render(wrap(<BusinessHome />));
    expect(await screen.findByTestId("biz-paused-only")).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(mockKv.has(SNAPSHOT_KEY)).toBe(false);
  });
});
