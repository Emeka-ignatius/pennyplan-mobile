// Home (Main.dc.html, P2-Saved, P2-SavedOffline): normal, loading, offline and problem states, rendered with the real
// queries against a fake API, and today's entries from a real SQLite diary.
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { __clipboard, getStringAsync } from "@/__mocks__/expo-clipboard";

import { __resetSavedStore, noteSaved } from "@/components/home/saved-store";
import { homeCopy } from "@/lib/lang/words";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { captureCopyEnglish } from "@/lib/messages-native/capture-copy";
import { homeNativeCopyEnglish } from "@/lib/messages-native/home-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry } from "@/lib/offline-sync/outbox";
import { openTestDiary } from "@/test/diary";

import { fakeApi, goodDay, ME, SAFE, settleScreens, wrap } from "./home-harness";

const mockApi = fakeApi();
const mockDiary: { db: PennyPlanDb | null } = { db: null };
const mockNetwork: { online: boolean; listeners: Set<(v: boolean) => void> } = { online: true, listeners: new Set() };
jest.mock("@/lib/offline-sync/runtime", () => ({
  getDb: async () => mockDiary.db,
  subscribeNetwork: (cb: (v: boolean) => void) => {
    mockNetwork.listeners.add(cb);
    cb(mockNetwork.online);
    return () => mockNetwork.listeners.delete(cb);
  },
  sendNow: jest.fn(async () => ({ state: "offline", pending: 0 })),
  startOfflineSync: jest.fn(() => () => undefined),
}));
const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { push: (...a: unknown[]) => mockPush(...a), navigate: (...a: unknown[]) => mockNavigate(...a), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    useFocusEffect: (cb: () => void) => useEffect(() => cb(), [cb]),
    useLocalSearchParams: () => ({}),
  };
});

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
  mockApi.calls.length = 0;
  mockApi.setOffline(false);
  mockNetwork.online = true;
  mockDiary.db = await openTestDiary();
  mockPush.mockClear();
  mockNavigate.mockClear();
  __resetSavedStore();
});
afterEach(async () => {
  await settleScreens();
  await mockDiary.db?.close().catch(() => undefined);
});

/**
 * "n minutes ago", but never before today's midnight: a run just after 00:00 must still find these under "Today".
 * Older stays older (a few milliseconds after midnight at the floor), so the order the tests read is the same at any hour.
 */
const minutesAgo = (n: number) => {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const floor = midnight.getTime() + (120 - n);
  return new Date(Math.max(Date.now() - n * 60_000, floor)).toISOString();
};

describe("Home", () => {
  it("normal: greeting, safe to spend with the ring, today's entries from the phone, the streak", async () => {
    goodDay(mockApi);
    await createEntry(mockDiary.db!, { type: "EXPENSE", amountKobo: 450000, categoryId: "cat_food", accountId: "acc-opay", note: "rice", occurredAt: minutesAgo(5) });
    await createEntry(mockDiary.db!, { type: "EXPENSE", amountKobo: 30000, categoryId: "cat_transport", accountId: "acc-cash", note: "bus to work", occurredAt: minutesAgo(30) });
    await render(wrap(<Home />));

    expect(await screen.findByText("Hello, Ada")).toBeTruthy();
    expect(await screen.findByText("₦3,200")).toBeTruthy();
    expect(screen.getByText(homeCopyEnglish.leftFor("₦9,600", "WEEK", 3))).toBeTruthy();
    expect(screen.getByTestId("safe-ring").props.accessibilityLabel).toBe(homeCopyEnglish.percentLeft(60));
    expect(screen.queryByTestId("safe-set-limit")).toBeNull();

    expect(await screen.findByText(homeCopyEnglish.dayTotal("Today", "₦4,800"))).toBeTruthy();
    const list = await screen.findByTestId("today-list");
    expect(within(list).getByText("Food")).toBeTruthy();
    expect(await within(list).findByText("OPay")).toBeTruthy();
    expect(within(list).getAllByTestId("entry-pending")).toHaveLength(2); // not sent yet: the calm cloud mark
    expect(await screen.findByText(/4 days logged in a row\./)).toBeTruthy();
    expect(screen.getByText(new RegExp(homeNativeCopyEnglish.keepGoing))).toBeTruthy();
    expect(screen.queryByTestId("offline-banner")).toBeNull();
  });

  it("in Yoruba (set on the web): the web's reviewed Yoruba lines, English for drafts and mobile-only lines, never a key", async () => {
    goodDay(mockApi);
    mockApi.routes["GET /v1/me"] = () => ({ status: 200, body: { ...ME, language: "YO" } });
    await render(wrap(<Home />));
    const yo = homeCopy("YO");
    expect(await screen.findByText(yo.hello("Ada Obi"))).toBeTruthy();
    expect(yo.hello("Ada Obi")).toBe("Báwo, Ada"); // reviewed in the web's yo.json
    expect(await screen.findByText(yo.leftFor("₦9,600", "WEEK", 3))).toBeTruthy();
    expect(yo.leftFor("₦9,600", "WEEK", 3)).not.toBe(homeCopyEnglish.leftFor("₦9,600", "WEEK", 3));
    expect(await screen.findByText(new RegExp(homeNativeCopyEnglish.keepGoing))).toBeTruthy(); // mobile-only: English
    expect(screen.queryByText(/^home\./)).toBeNull();
  });

  it("the Penny Bar opens quick add; the hero opens Budgets; See all opens Activity", async () => {
    goodDay(mockApi);
    await render(wrap(<Home />));
    await fireEvent.press(await screen.findByTestId("penny-bar"));
    expect(mockPush).toHaveBeenCalledWith("/add");
    await fireEvent.press(await screen.findByTestId("safe-card"));
    expect(mockNavigate).toHaveBeenCalledWith("/budgets");
    await fireEvent.press(screen.getByTestId("today-see-all"));
    expect(mockNavigate).toHaveBeenCalledWith("/activity");
  });

  it("loading: skeletons, never a spinner page", async () => {
    goodDay(mockApi);
    mockApi.routes["GET /v1/budgets/safe-to-spend"] = () => "hang";
    await render(wrap(<Home />));
    expect(screen.getByTestId("safe-loading")).toBeTruthy();
    expect(screen.queryByTestId("safe-amount")).toBeNull();
  });

  it("empty day: the kind empty line", async () => {
    goodDay(mockApi);
    await render(wrap(<Home />));
    expect(await screen.findByTestId("today-empty")).toBeTruthy();
    expect(screen.getByText(homeCopyEnglish.emptyList)).toBeTruthy();
  });

  it("offline: the amber banner with the waiting count, today's entries still there, a calm hero", async () => {
    goodDay(mockApi);
    mockApi.setOffline(true);
    mockNetwork.online = false;
    await createEntry(mockDiary.db!, { type: "EXPENSE", amountKobo: 450000, categoryId: "cat_food", note: "rice", occurredAt: minutesAgo(2) });
    await createEntry(mockDiary.db!, { type: "EXPENSE", amountKobo: 30000, note: "bus", occurredAt: minutesAgo(3) });
    await render(wrap(<Home />));

    const banner = await screen.findByTestId("offline-banner");
    expect(within(banner).getByText(new RegExp(homeNativeCopyEnglish.offlineBanner.replace(".", "\\.")))).toBeTruthy();
    expect(await within(banner).findByText(new RegExp(homeNativeCopyEnglish.waitingCount(2)))).toBeTruthy();
    expect(await screen.findByTestId("today-list")).toBeTruthy();
    expect(await screen.findByTestId("safe-offline")).toBeTruthy();
    expect(screen.getByText(homeNativeCopyEnglish.safeOffline)).toBeTruthy();
  });

  it("problem: the server can't give the number; Home stays calm and logging still works", async () => {
    goodDay(mockApi);
    mockApi.routes["GET /v1/budgets/safe-to-spend"] = () => ({ status: 500, body: { code: "INTERNAL" } });
    await render(wrap(<Home />));
    expect(await screen.findByTestId("safe-offline")).toBeTruthy();
    expect(screen.getByTestId("penny-bar")).toBeTruthy();
  });

  it("no budget yet: 'Set a weekly limit' (DESIGN.md), the number based on recent income still shown", async () => {
    goodDay(mockApi);
    mockApi.routes["GET /v1/budgets/safe-to-spend"] = () => ({ status: 200, body: { ...SAFE, basis: "recent_income" } });
    mockApi.routes["GET /v1/budgets"] = () => ({ status: 200, body: [] });
    await render(wrap(<Home />));
    expect(await screen.findByTestId("safe-set-limit")).toBeTruthy();
    expect(screen.queryByTestId("safe-ring")).toBeNull();
  });

  it("just after a spend saved on the phone: the number drops at once and says what it was", async () => {
    goodDay(mockApi);
    const rice = await createEntry(mockDiary.db!, { type: "EXPENSE", amountKobo: 150000, categoryId: "cat_food", note: "rice" });
    await act(async () => noteSaved({ id: rice.id, amountKobo: rice.amountKobo, type: rice.type, name: "Rice", captureId: null }, 10_000));
    await render(wrap(<Home />));
    await waitFor(() => expect(screen.getByTestId("safe-amount").props.children).toBe("₦1,700"));
    expect(screen.getByTestId("safe-was").props.children).toBe(homeNativeCopyEnglish.wasBefore("₦3,200"));
    expect(screen.getByText(homeCopyEnglish.leftFor("₦8,100", "WEEK", 3))).toBeTruthy();
  });

  it("safe to spend is in whole naira, rounded down like Budgets: ₦20,000 over 7 days shows ₦2,857, never ₦2,857.14", async () => {
    goodDay(mockApi);
    mockApi.routes["GET /v1/budgets/safe-to-spend"] = () => ({ status: 200, body: { ...SAFE, dailyAllowanceKobo: 285_714, leftTodayKobo: 285_714, remainingInPeriodKobo: 2_000_000, daysLeft: 7 } });
    await render(wrap(<Home />));
    await waitFor(() => expect(screen.getByTestId("safe-amount").props.children).toBe("₦2,857"));
    expect(screen.getByText(homeCopyEnglish.leftFor("₦20,000", "WEEK", 7))).toBeTruthy();
  });

  it("just after a spend, the number and what it was are both in whole naira", async () => {
    goodDay(mockApi);
    mockApi.routes["GET /v1/budgets/safe-to-spend"] = () => ({ status: 200, body: { ...SAFE, leftTodayKobo: 285_799 } });
    const rice = await createEntry(mockDiary.db!, { type: "EXPENSE", amountKobo: 150_050, categoryId: "cat_food", note: "rice" });
    await act(async () => noteSaved({ id: rice.id, amountKobo: rice.amountKobo, type: rice.type, name: "Rice", captureId: null }, 10_000));
    await render(wrap(<Home />));
    // 285,799 − 150,050 = 135,749 kobo → ₦1,357 (down); before it: 285,799 → ₦2,857
    await waitFor(() => expect(screen.getByTestId("safe-amount").props.children).toBe("₦1,357"));
    expect(screen.getByTestId("safe-was").props.children).toBe(homeNativeCopyEnglish.wasBefore("₦2,857"));
  });
});

describe("Home: the Penny Bar's mic and Paste", () => {
  it("the mic opens quick add on Speak", async () => {
    goodDay(mockApi);
    await render(wrap(<Home />));
    await fireEvent.press(await screen.findByTestId("penny-bar-mic"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/add", params: { tab: "speak" } });
  });

  it("Paste reads the clipboard only on the tap and opens Paste alert with the words", async () => {
    goodDay(mockApi);
    __clipboard.text = "GTBank Debit Amt: NGN4,500.00";
    (getStringAsync as jest.Mock).mockClear();
    await render(wrap(<Home />));
    await screen.findByTestId("penny-bar-paste");
    expect(getStringAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("penny-bar-paste"));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: "/add", params: { tab: "paste", text: "GTBank Debit Amt: NGN4,500.00", from: "clipboard" } }));
    expect(getStringAsync).toHaveBeenCalledTimes(1);
  });

  it("an empty clipboard: a calm toast, and quick add is not opened", async () => {
    goodDay(mockApi);
    __clipboard.text = "";
    await render(wrap(<Home />));
    await fireEvent.press(await screen.findByTestId("penny-bar-paste"));
    expect(await screen.findByText(captureCopyEnglish.pasteEmpty)).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
