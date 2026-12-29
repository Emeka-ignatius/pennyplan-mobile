// Business mode screens (B1-BusinessHome, B2-BusinessOnlyHome, B1-BusinessActivity, B2-Report, B2-StatementSent), rendered with the
// real queries against a fake API and the business entries in a real SQLite diary: normal, empty, loading, offline and problem.
import { onlineManager } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { BusinessActivity } from "@/components/business/business-activity";
import { BusinessHome } from "@/components/business/business-home";
import { BusinessReport } from "@/components/business/business-report";
import { StatementSent } from "@/components/business/statement-sent";
import { businessCopy } from "@/lib/messages/business-copy";
import { statementCopy } from "@/lib/messages/statement-copy";
import { businessNativeCopyEnglish as W } from "@/lib/messages-native/business-copy";
import { businessScreenCopyEnglish as SC } from "@/lib/messages-native/business-screens-copy";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry, type NewEntry } from "@/lib/offline-sync/outbox";
import { saveBusiness } from "@/lib/offline-sync/saved-business";
import { openTestDiary } from "@/test/diary";

import { fakeApi, goodDay, ME, settleScreens, wrap } from "./home-harness";

const mockApi = fakeApi();
const mockDiary: { db: PennyPlanDb | null } = { db: null };
const mockNetwork = { online: true };
jest.mock("@/lib/offline-sync/runtime", () => ({
  getDb: async () => mockDiary.db,
  subscribeNetwork: (cb: (v: boolean) => void) => {
    cb(mockNetwork.online);
    return () => undefined;
  },
  sendNow: jest.fn(async () => ({ state: "offline", pending: 0 })),
  startOfflineSync: jest.fn(() => () => undefined),
}));
const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockParams: { value: Record<string, string> } = { value: {} };
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { push: (...a: unknown[]) => mockPush(...a), navigate: (...a: unknown[]) => mockNavigate(...a), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    useFocusEffect: (cb: () => void) => useEffect(() => cb(), [cb]),
    useLocalSearchParams: () => mockParams.value,
    usePathname: () => "/business",
  };
});
const mockKv = new Map<string, string>();
jest.mock("expo-sqlite/kv-store", () => ({
  Storage: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => void mockKv.set(k, v), removeItemSync: (k: string) => void mockKv.delete(k) },
}));
const mockOpenEmail = jest.fn();
jest.mock("@/lib/auth/email-app", () => ({ openEmailApp: (...a: unknown[]) => mockOpenEmail(...a) }));

const BUSINESS = { name: "Ike's Kitchen", startedOn: "2026-11-01", openingCashKobo: null, paused: false, createdAt: "2026-11-01T08:00:00.000Z" };
const EN = businessCopy;
const B = businessOnboardingCopy("EN");
const S = statementCopy;

const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = mockApi.fetch as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
  onlineManager.setOnline(true);
});

function useFor(value: "BOTH" | "BUSINESS") {
  mockApi.routes["GET /v1/me"] = () => ({ status: 200, body: { ...ME, useFor: value, toursSeen: ["home"] } });
}

beforeEach(async () => {
  for (const k of Object.keys(mockApi.routes)) delete mockApi.routes[k];
  mockApi.calls.length = 0;
  mockApi.setOffline(false);
  mockNetwork.online = true;
  onlineManager.setOnline(true);
  mockDiary.db = await openTestDiary();
  mockPush.mockClear();
  mockNavigate.mockClear();
  mockOpenEmail.mockClear();
  mockKv.clear();
  mockParams.value = {};
  goodDay(mockApi);
  useFor("BOTH");
  mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: BUSINESS });
});
afterEach(async () => {
  await settleScreens();
  await mockDiary.db?.close().catch(() => undefined);
});

const now = () => new Date().toISOString();
const earlierThisMonth = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 30).toISOString();
};
const add = (e: Partial<NewEntry> & Pick<NewEntry, "businessKind" | "amountKobo">) =>
  createEntry(mockDiary.db!, { type: e.businessKind === "SALE" || e.businessKind === "CAPITAL_IN" ? "INCOME" : "EXPENSE", occurredAt: now(), note: "", businessCategory: null, ...e });
async function aGoodDay() {
  await add({ businessKind: "SALE", amountKobo: 1_500_000, note: "jollof" });
  await add({ businessKind: "COST", businessCategory: "STOCK", amountKobo: 600_000, note: "rice" });
  await add({ businessKind: "CAPITAL_IN", amountKobo: 5_000_000, occurredAt: earlierThisMonth() });
  // a personal entry: never on a business screen
  await createEntry(mockDiary.db!, { type: "EXPENSE", amountKobo: 30_000, occurredAt: now(), note: "bus", categoryId: "cat_transport" });
}

describe("Business home, someone with both", () => {
  it("normal: today's profit from the phone's entries, paid back, today's list (no personal entries), the Penny Bar adds to the business", async () => {
    await aGoodDay();
    await render(wrap(<BusinessHome />));
    expect((await screen.findByTestId("biz-hero-amount")).props.children).toBe("₦9,000");
    expect(screen.getByTestId("biz-range-today").props.accessibilityState.selected).toBe(true);
    expect(screen.getByLabelText(W.paidBack(18))).toBeTruthy(); // ₦9,000 earned back of ₦50,000 put in
    const today = screen.getByTestId("biz-today-list");
    expect(within(today).getByText("jollof")).toBeTruthy();
    expect(within(today).getByText("rice")).toBeTruthy();
    expect(within(today).queryByText("bus")).toBeNull();
    expect(screen.getByTestId("biz-week")).toBeTruthy();
    expect(screen.getByTestId("biz-put-in")).toBeTruthy();
    expect(screen.getByTestId("biz-tip")).toBeTruthy(); // Penny's tip: when the money put in is all back at this pace
    expect(screen.getByText(W.seeAllCount(2))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("penny-bar"));
    expect(mockPush).toHaveBeenCalledWith("/business/add");
    // the mic on the quick-capture bar opens the sheet listening
    expect(screen.getByLabelText(SC.speakSaleOrCost)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("penny-bar-mic"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/business/add", params: { speak: "1" } });
  });

  it("an entry opens in the business card to change", async () => {
    const sale = await add({ businessKind: "SALE", amountKobo: 1_500_000, note: "jollof" });
    await render(wrap(<BusinessHome />));
    await fireEvent.press(await screen.findByText("jollof"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/business/add", params: { entry: sale.id } });
  });

  it("empty: the Home keeps its shape at ₦0, with the way to log the first sale where today's list goes", async () => {
    await render(wrap(<BusinessHome />));
    expect(await screen.findByTestId("biz-empty")).toBeTruthy();
    expect(screen.getByTestId("biz-hero-amount").props.children).toBe("₦0");
    expect(screen.getByTestId("biz-week")).toBeTruthy();
    expect(screen.getByTestId("penny-bar-mic")).toBeTruthy();
    expect(screen.queryByTestId("biz-put-in")).toBeNull();
    await fireEvent.press(screen.getByTestId("biz-empty-add"));
    expect(mockPush).toHaveBeenCalledWith("/business/add");
  });

  it("loading: quiet blocks while the business is not known", async () => {
    mockApi.routes["GET /v1/business"] = () => "hang";
    await render(wrap(<BusinessHome />));
    expect(await screen.findByTestId("biz-loading")).toBeTruthy();
    expect(screen.getByLabelText(EN.loadingLabel)).toBeTruthy();
  });

  it("offline: the phone's memory of the business opens the screen, the numbers still count, the amber banner shows", async () => {
    await saveBusiness(mockDiary.db!, "user-ada", { name: BUSINESS.name, startedOn: BUSINESS.startedOn, openingCashKobo: null, paused: false, sells: null });
    await aGoodDay();
    mockNetwork.online = false;
    onlineManager.setOnline(false); // a read with no signal pauses (it never fails): the phone's memory must answer
    await render(wrap(<BusinessHome />));
    expect((await screen.findByTestId("biz-hero-amount")).props.children).toBe("₦9,000");
    expect(screen.getByTestId("offline-banner")).toBeTruthy();
  });

  it("problem: the server can't answer, so the phone's memory is used", async () => {
    await saveBusiness(mockDiary.db!, "user-ada", { name: BUSINESS.name, startedOn: BUSINESS.startedOn, openingCashKobo: null, paused: false, sells: null });
    mockApi.routes["GET /v1/business"] = () => ({ status: 500, body: { code: "INTERNAL" } });
    await aGoodDay();
    await render(wrap(<BusinessHome />));
    await waitFor(() => expect(screen.getByTestId("biz-hero-amount").props.children).toBe("₦9,000"), { timeout: 5000 });
  });

  it("turned off in Settings: says so, entries kept, one way back", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: { ...BUSINESS, paused: true } });
    await render(wrap(<BusinessHome />));
    expect(await screen.findByTestId("biz-paused")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("biz-paused-settings"));
    expect(mockPush).toHaveBeenCalledWith("/business/settings");
  });
});

describe("Business home: what you sell, asked once for a business set up before the question (owner, 29 Dec 2026)", () => {
  it("asks calmly under the bar, never blocks logging, and Save sends PATCH { sells }; then it is gone", async () => {
    let current: Record<string, unknown> = { ...BUSINESS, sells: null };
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: current });
    mockApi.routes["PATCH /v1/business"] = (body) => {
      current = { ...current, ...(body as object) };
      return { status: 200, body: current };
    };
    await render(wrap(<BusinessHome />));
    expect(await screen.findByText(B.askTitle("Ike's Kitchen"))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("penny-bar")); // logging still works while it asks
    expect(mockPush).toHaveBeenCalledWith("/business/add");
    expect(screen.getByTestId("sells-ask-save").props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByTestId("sells-FOOD"));
    await fireEvent.press(screen.getByTestId("sells-ask-save"));
    await waitFor(() => expect(mockApi.called("PATCH /v1/business")[0]?.body).toEqual({ sells: "FOOD" }));
    await waitFor(() => expect(screen.queryByTestId("sells-ask")).toBeNull());
  });

  it("Not now hides it for good on this phone", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: { ...BUSINESS, sells: null } });
    const first = await render(wrap(<BusinessHome />));
    await fireEvent.press(await screen.findByTestId("sells-ask-later"));
    expect(screen.queryByTestId("sells-ask")).toBeNull();
    expect(mockApi.called("PATCH /v1/business")).toHaveLength(0);
    await first.unmount();
    await render(wrap(<BusinessHome />));
    expect(await screen.findByTestId("biz-home")).toBeTruthy();
    await waitFor(() => expect(mockApi.called("GET /v1/business").length).toBeGreaterThan(0));
    expect(screen.queryByTestId("sells-ask")).toBeNull();
  });

  it("no signal: the pick stays and it says a connection is needed", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: { ...BUSINESS, sells: null } });
    await render(wrap(<BusinessHome />));
    await fireEvent.press(await screen.findByTestId("sells-BEAUTY"));
    mockApi.setOffline(true);
    await fireEvent.press(screen.getByTestId("sells-ask-save"));
    expect(await screen.findByText(B.askNeedsConnection)).toBeTruthy();
    expect(screen.getByTestId("sells-BEAUTY").props.accessibilityState).toMatchObject({ selected: true });
  });

  it("a business that already said is never asked", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: { ...BUSINESS, sells: "FASHION" } });
    await render(wrap(<BusinessHome />));
    expect(await screen.findByTestId("biz-home")).toBeTruthy();
    await waitFor(() => expect(mockApi.called("GET /v1/business").length).toBeGreaterThan(0));
    expect(screen.queryByTestId("sells-ask")).toBeNull();
  });
});

describe("Business home: the first-run tour (B3-BusinessTour)", () => {
  it("rings the quick-capture bar once with the business card; Got it remembers it on the account", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: { ...BUSINESS, sells: "FOOD" } });
    mockApi.routes["PATCH /v1/me"] = (body) => ({ status: 200, body: { ...ME, useFor: "BOTH", ...(body as object) } });
    await render(wrap(<BusinessHome />));
    expect(await screen.findByText(B.tourTitle, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText(B.tourBody)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("home-tour-done"));
    await waitFor(() => expect(mockApi.called("PATCH /v1/me")[0]?.body).toEqual({ toursSeen: ["home", "business"] }));
    expect(screen.queryByText(B.tourTitle)).toBeNull();
  });
});

describe("Business home, a business-only account", () => {
  it("the business's name, this month's profit with Report, what you keep of every ₦100, Sold and Costs", async () => {
    useFor("BUSINESS");
    await aGoodDay();
    await render(wrap(<BusinessHome />));
    expect((await screen.findByTestId("biz-name")).props.children).toBe("Ike's Kitchen");
    expect(screen.getByTestId("biz-hero-amount").props.children).toBe("₦9,000");
    expect(screen.getByTestId("biz-keep").props.children).toBe(W.keepOf100("₦60"));
    expect(screen.getByTestId("biz-sold").props.children).toBe("₦15,000");
    expect(screen.getByTestId("biz-costs").props.children).toBe("₦6,000");
    expect(screen.queryByTestId("biz-range")).toBeNull();
    await fireEvent.press(screen.getByTestId("biz-hero"));
    expect(mockPush).toHaveBeenCalledWith("/business/report");
  });
});

describe("Business activity", () => {
  it("normal: business entries only, a day heading with the day's profit, filters by kind", async () => {
    await aGoodDay();
    await render(wrap(<BusinessActivity />));
    expect(await screen.findByText("jollof")).toBeTruthy();
    expect(screen.queryByText("bus")).toBeNull();
    expect(screen.getByText(SC.dayProfit("₦9,000"))).toBeTruthy();
    expect(screen.getByText(SC.newestFirst("Ike's Kitchen"))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("biz-filter-costs"));
    await waitFor(() => expect(screen.queryByText("jollof")).toBeNull());
    expect(screen.getByText("rice")).toBeTruthy();
  });

  it("no match: says so, and All brings everything back", async () => {
    await aGoodDay();
    await render(wrap(<BusinessActivity />));
    await screen.findByText("jollof");
    await fireEvent.press(screen.getByTestId("biz-filter-out"));
    expect(await screen.findByTestId("biz-no-match")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("biz-filter-all"));
    expect(await screen.findByText("jollof")).toBeTruthy();
  });

  it("empty: the way to log the first one", async () => {
    await render(wrap(<BusinessActivity />));
    expect(await screen.findByTestId("biz-empty")).toBeTruthy();
  });
});

describe("Business report and the emailed PDF", () => {
  it("normal: this month from the phone's entries; the PDF is emailed (no download) and the sent screen opens", async () => {
    await aGoodDay();
    mockApi.routes["POST /v1/business/statements"] = () => ({ status: 200, body: { sent: true, period: "THIS_MONTH", entries: 3, salesKobo: 1_500_000, costsKobo: 600_000, netProfitKobo: 900_000, marginPercent: 60, emailedTo: "a***@example.com" } });
    await render(wrap(<BusinessReport />));
    expect(within(await screen.findByTestId("report-lead")).getByText(SC.leadProfit("₦9,000"))).toBeTruthy();
    expect(screen.getByText(SC.keepOf("₦60"))).toBeTruthy();
    expect(screen.getByTestId("report-costs")).toBeTruthy();
    expect(within(screen.getByTestId("report-items")).getByText("jollof")).toBeTruthy();
    expect(screen.getByTestId("report-tip")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("report-send"));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: "/business/statement-sent", params: expect.objectContaining({ email: "a***@example.com", name: "Ike's Kitchen", profit: "₦9,000" }) }));
    expect(mockApi.called("POST /v1/business/statements")[0].body).toEqual({ period: "THIS_MONTH" });
  });

  it("problem: the server's reason in plain words, the screen stays", async () => {
    await aGoodDay();
    mockApi.routes["POST /v1/business/statements"] = () => ({ status: 429, body: { code: "TOO_MANY", message: "x", details: { reason: "STATEMENT_TOO_SOON" } } });
    await render(wrap(<BusinessReport />));
    await fireEvent.press(await screen.findByTestId("report-send"));
    expect((await screen.findByTestId("report-message")).props.children).toBe(S.tooSoon);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("offline: the figures still show; emailing waits for a signal", async () => {
    await aGoodDay();
    mockNetwork.online = false;
    await render(wrap(<BusinessReport />));
    expect(within(await screen.findByTestId("report-lead")).getByText(SC.leadProfit("₦9,000"))).toBeTruthy();
    expect(screen.getByTestId("report-offline")).toBeTruthy();
    expect(screen.getByTestId("report-send").props.accessibilityState.disabled).toBe(true);
  });

  it("other days: last month is empty here, and all time asks for the days since the start", async () => {
    await aGoodDay();
    mockApi.routes["POST /v1/business/statements"] = () => ({ status: 200, body: { sent: true, period: "CUSTOM", entries: 3, salesKobo: 1_500_000, costsKobo: 600_000, netProfitKobo: 900_000, marginPercent: 60, emailedTo: "a***@example.com" } });
    await render(wrap(<BusinessReport />));
    await fireEvent.press(await screen.findByTestId("report-last"));
    expect(await screen.findByTestId("report-empty")).toBeTruthy(); // nothing logged in November
    await fireEvent.press(screen.getByTestId("report-all"));
    expect(within(await screen.findByTestId("report-lead")).getByText(SC.leadProfit("₦9,000"))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("report-send"));
    await waitFor(() => expect(mockApi.called("POST /v1/business/statements")[0].body).toMatchObject({ period: "CUSTOM", from: "2026-11-01" }));
  });

  it("empty: nothing on those days", async () => {
    await render(wrap(<BusinessReport />));
    expect(await screen.findByTestId("report-empty")).toBeTruthy();
  });

  it("loading: quiet blocks", async () => {
    mockApi.routes["GET /v1/business"] = () => "hang";
    await render(wrap(<BusinessReport />));
    expect(await screen.findByTestId("report-loading")).toBeTruthy();
  });
});

describe("Statement sent", () => {
  it("where it went, what is in it, the email app and back", async () => {
    mockParams.value = { email: "a***@example.com", days: "1 Dec 2026 to 27 Dec 2026", profit: "₦9,000", name: "Ike's Kitchen" };
    await render(wrap(<StatementSent />));
    expect((await screen.findByTestId("statement-sent-body")).props.children).toBe(W.sentBody("Ike's Kitchen", "a***@example.com"));
    expect(screen.getByText("₦9,000")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("statement-open-email"));
    expect(mockOpenEmail).toHaveBeenCalled();
  });
});
