// Which layout a person gets, with Expo Router's own test router and the REAL tabs layouts: a personal-only person's tabs are exactly
// as before (Home · Activity · ＋ · Insights · Budgets, the logo, no switch); someone with both gets the Personal | Business switch
// on Home; a business-only account lands on the business screens with Home · Activity · ＋ · Report · Settings.
import { notifyManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Slot } from "expo-router";
import { act, cleanup, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastProvider } from "@/components/ui/toast";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { openTestDiary } from "@/test/diary";

import { fakeApi, goodDay, ME } from "./home-harness";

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
// The phone's small key-value store, in memory (the announcement and the tour read it).
jest.mock("expo-sqlite/kv-store", () => {
  const data = new Map<string, string>();
  return { Storage: { getItemSync: (k: string) => data.get(k) ?? null, setItemSync: (k: string, v: string) => void data.set(k, v), removeItemSync: (k: string) => void data.delete(k) } };
});

/* eslint-disable import/first */
import TabsLayout from "@/app/(app)/(tabs)/_layout";
import BusinessTabsLayout from "@/app/(app)/business/(tabs)/_layout";
/* eslint-enable import/first */

const BUSINESS = { name: "Ike's Kitchen", startedOn: "2026-11-01", openingCashKobo: null, paused: false, createdAt: "2026-11-01T08:00:00.000Z" };

let client: QueryClient;
function Root() {
  return (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ToastProvider>
          <Slot />
        </ToastProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
const page = (name: string) =>
  function Page() {
    return <Text>{name}</Text>;
  };
const routes = {
  _layout: Root,
  "(app)/(tabs)/_layout": TabsLayout,
  "(app)/(tabs)/home/index": page("personal home"),
  "(app)/(tabs)/activity/index": page("personal activity"),
  "(app)/(tabs)/insights/index": page("insights"),
  "(app)/(tabs)/budgets/index": page("budgets"),
  "(app)/business/(tabs)/_layout": BusinessTabsLayout,
  "(app)/business/(tabs)/index": page("business home"),
  "(app)/business/(tabs)/activity": page("business activity"),
  "(app)/business/(tabs)/report": page("business report"),
  "(app)/settings/index": page("settings"),
};

const realFetch = globalThis.fetch;
beforeAll(() => {
  // renderRouter turns on fake timers before the first render; TanStack Query's updates must not wait on a faked setTimeout
  notifyManager.setScheduler((cb) => void Promise.resolve().then(cb));
  globalThis.fetch = mockApi.fetch as unknown as typeof fetch;
});
afterAll(() => {
  notifyManager.setScheduler((cb) => setTimeout(cb, 0));
  globalThis.fetch = realFetch;
});
beforeEach(async () => {
  jest.useRealTimers();
  for (const k of Object.keys(mockApi.routes)) delete mockApi.routes[k];
  mockApi.calls.length = 0;
  mockDiary.db = await openTestDiary();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  goodDay(mockApi);
});
afterEach(async () => {
  jest.useRealTimers();
  await cleanup();
  client.clear();
  // the diary is a fresh in-memory one per test; closing it here would wait on the router's unmount, so it is just dropped
  mockDiary.db = null;
});

function person(useFor: "PERSONAL" | "BOTH" | "BUSINESS", business: unknown) {
  mockApi.routes["GET /v1/me"] = () => ({ status: 200, body: { ...ME, useFor, toursSeen: [] } });
  mockApi.routes["GET /v1/business"] = () => (business ? { status: 200, body: business } : { status: 404, body: { code: "NOT_FOUND", details: { reason: "NOT_TURNED_ON" } } });
}
/** renderRouter turns on fake timers; the fake API and the diary need real ones, so they go back on at once. */
async function open(initialUrl: string) {
  const r = await renderRouter(routes, { initialUrl });
  jest.useRealTimers();
  return r;
}
const navKeys = () => screen.queryAllByTestId(/^nav-(?!add)/).map((n) => n.props.testID);

describe("layouts", () => {
  it("a personal-only person: the personal tabs exactly as before, the logo, no switch", async () => {
    person("PERSONAL", null);
    const r = await open("/home");
    expect(await screen.findByText("personal home", {}, { timeout: 5000 })).toBeTruthy();
    await waitFor(() => expect(mockApi.called("GET /v1/business").length).toBeGreaterThan(0));
    expect(navKeys()).toEqual(["nav-home", "nav-activity", "nav-insights", "nav-budgets"]);
    expect(screen.queryByTestId("mode-switch")).toBeNull();
    expect(r.getPathname()).toBe("/home");
  });

  it("someone who said Both but has no business yet: still the personal layout", async () => {
    person("BOTH", null);
    await open("/home");
    expect(await screen.findByText("personal home", {}, { timeout: 5000 })).toBeTruthy();
    await waitFor(() => expect(mockApi.called("GET /v1/business").length).toBeGreaterThan(0));
    expect(screen.queryByTestId("mode-switch")).toBeNull();
    expect(navKeys()).toEqual(["nav-home", "nav-activity", "nav-insights", "nav-budgets"]);
  });

  it("both: the personal tabs with the Personal | Business switch on Home; Business opens the business screens and their nav", async () => {
    person("BOTH", BUSINESS);
    const r = await open("/home");
    expect(await screen.findByTestId("mode-switch", {}, { timeout: 5000 })).toBeTruthy();
    expect(navKeys()).toEqual(["nav-home", "nav-activity", "nav-insights", "nav-budgets"]);
    await act(async () => fireEvent.press(screen.getByTestId("mode-business")));
    expect(await screen.findByText("business home", {}, { timeout: 5000 })).toBeTruthy();
    expect(r.getPathname()).toBe("/business");
    expect(navKeys()).toEqual(["nav-home", "nav-activity", "nav-report", "nav-personal"]);
  });

  it("business only: lands on the business screens with Home · Activity · ＋ · Report · Settings, no switch", async () => {
    person("BUSINESS", BUSINESS);
    const r = await open("/home");
    expect(await screen.findByText("business home", {}, { timeout: 5000 })).toBeTruthy();
    expect(r.getPathname()).toBe("/business");
    expect(navKeys()).toEqual(["nav-home", "nav-activity", "nav-report", "nav-settings"]);
    expect(screen.queryByTestId("mode-switch")).toBeNull();
  });

  it("a business turned off elsewhere: the business screens send them to the personal Home", async () => {
    person("BOTH", null);
    const r = await open("/business");
    expect(await screen.findByText("personal home", {}, { timeout: 5000 })).toBeTruthy();
    expect(r.getPathname()).toBe("/home");
  });
});
