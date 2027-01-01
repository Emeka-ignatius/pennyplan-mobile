// Home's M8 hook-in: the figure Home shows becomes the widget's snapshot, the widgets are redrawn, and words shared
// while signed out open quick add on Paste alert. Real queries against a fake API, a real SQLite diary.
import { render, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";
import { requestWidgetUpdate } from "react-native-android-widget";

import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { SHARE_KEY, resetIncomingForTests } from "@/lib/share/incoming";
import { SNAPSHOT_KEY } from "@/lib/widget/snapshot";
import { openTestDiary } from "@/test/diary";

import { fakeApi, goodDay, settleScreens, wrap } from "./home-harness";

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
const mockPush = jest.fn();
const mockFocus = { focused: true };
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { push: (...a: unknown[]) => mockPush(...a), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    // Home in front (focused), or covered (someone with both sides on the Business Home)
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(() => (mockFocus.focused ? cb() : undefined), [cb]),
    useLocalSearchParams: () => ({}),
  };
});
const mockKv = new Map<string, string>();
jest.mock("expo-sqlite/kv-store", () => ({
  Storage: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => void mockKv.set(k, v), removeItemSync: (k: string) => void mockKv.delete(k) },
}));

// eslint-disable-next-line import/first
import Home from "@/app/(app)/(tabs)/home/index";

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
  mockPush.mockClear();
  mockFocus.focused = true;
  (requestWidgetUpdate as jest.Mock).mockClear();
  resetIncomingForTests();
  jest.replaceProperty(Platform, "OS", "android");
});
afterEach(async () => {
  jest.restoreAllMocks();
  await settleScreens();
  await mockDiary.db?.close().catch(() => undefined);
});

describe("Home and the widget", () => {
  it("writes the figure Home shows to the widget's snapshot and redraws both widgets", async () => {
    goodDay(mockApi);
    await render(wrap(<Home />));
    expect(await screen.findByText("₦3,200")).toBeTruthy();
    await waitFor(() => expect(mockKv.get(SNAPSHOT_KEY)).toBeTruthy());
    const snapshot = JSON.parse(mockKv.get(SNAPSHOT_KEY)!);
    expect(snapshot).toMatchObject({ v: 1, basis: "budget", period: "WEEK", leftTodayKobo: 320000, remainingKobo: 960000, daysLeft: 3 });
    expect(JSON.stringify(snapshot)).not.toMatch(/Ada|ada@/); // never a name or an email
    await waitFor(() => expect((requestWidgetUpdate as jest.Mock).mock.calls.map((c) => c[0].widgetName)).toEqual(expect.arrayContaining(["SafeToSpend", "LogSpend"])));
  });

  it("takes the widget back from the business side when Home is opened (the last Home opened wins)", async () => {
    goodDay(mockApi);
    mockKv.set(SNAPSHOT_KEY, JSON.stringify({ v: 2, side: "business", userId: null, soldTodayKobo: 100, profitMonthKobo: 100, updatedAt: Date.now() }));
    await render(wrap(<Home />));
    expect(await screen.findByText("₦3,200")).toBeTruthy();
    await waitFor(() => expect(JSON.parse(mockKv.get(SNAPSHOT_KEY)!)).toMatchObject({ v: 1, leftTodayKobo: 320000 }));
  });

  it("leaves the business side on the widget while Home is covered by the Business Home", async () => {
    goodDay(mockApi);
    mockFocus.focused = false;
    const business = JSON.stringify({ v: 2, side: "business", userId: null, soldTodayKobo: 100, profitMonthKobo: 100, updatedAt: Date.now() });
    mockKv.set(SNAPSHOT_KEY, business);
    await render(wrap(<Home />));
    expect(await screen.findByText("₦3,200")).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(mockKv.get(SNAPSHOT_KEY)).toBe(business);
  });

  it("writes nothing while there is no figure (the API has not answered)", async () => {
    goodDay(mockApi);
    mockApi.routes["GET /v1/budgets/safe-to-spend"] = () => "hang";
    await render(wrap(<Home />));
    expect(await screen.findByText("Hello, Ada")).toBeTruthy();
    expect(mockKv.has(SNAPSHOT_KEY)).toBe(false);
  });

  it("opens quick add on Paste alert with words shared while signed out", async () => {
    goodDay(mockApi);
    mockKv.set(SHARE_KEY, JSON.stringify({ text: "Amt:NGN2,000.00 DR POS", at: Date.now() }));
    await render(wrap(<Home />));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: "/add", params: { tab: "paste", text: "Amt:NGN2,000.00 DR POS" } }));
    expect(mockKv.has(SHARE_KEY)).toBe(false);
  });
});
