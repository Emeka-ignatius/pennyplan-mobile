// Setting up and changing the business: B2-SetupBusiness and B2-FirstSale (inside onboarding), B2-BusinessSettings and its row in
// Settings, B2-Announce, and B2-OtherAccount. Real queries against a fake API, a real SQLite diary.
import { onlineManager, QueryClient } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";

import { BusinessAnnouncement } from "@/components/business/business-announcement";
import { BusinessSettings } from "@/components/business/business-settings";
import { OtherAccountLink, OPEN_BUSINESS_SETTINGS_KEY } from "@/components/business/other-account";
import type { TourStore } from "@/components/onboarding/use-home-tour";
import { SetupProvider, type SetupState } from "@/components/onboarding/setup-context";
import { BusinessSettingsRow } from "@/components/settings/business-slot";
import { businessCopy } from "@/lib/messages/business-copy";
import { businessNativeCopyEnglish as W } from "@/lib/messages-native/business-copy";
import { businessScreenCopyEnglish as S } from "@/lib/messages-native/business-screens-copy";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import { onboardingText } from "@/lib/messages-native/onboarding-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry } from "@/lib/offline-sync/outbox";
import { keys } from "@/lib/query/keys";
import { openTestDiary, peek } from "@/test/diary";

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
const mockRequestSync = jest.fn(async () => undefined);
jest.mock("@/lib/auth/phone", () => ({
  ...jest.requireActual("@/lib/auth/phone"),
  requestSync: () => mockRequestSync(),
}));
const mockSignOut = jest.fn(async () => "signed-out");
jest.mock("@/lib/auth/sign-out", () => ({ ...jest.requireActual("@/lib/auth/sign-out"), signOut: (...a: unknown[]) => mockSignOut(...(a as [])) }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockParams: { value: Record<string, string> } = { value: {} };
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), navigate: jest.fn(), back: jest.fn(), replace: (...a: unknown[]) => mockReplace(...a), canGoBack: () => true },
  useLocalSearchParams: () => mockParams.value,
  useFocusEffect: jest.fn(),
  usePathname: () => "/home",
}));

/* eslint-disable import/first */
import BusinessSetup from "@/app/onboarding/business";
import FirstSale from "@/app/onboarding/sale";
/* eslint-enable import/first */

const EN = businessCopy;
const O = onboardingText("EN");
const B = businessOnboardingCopy("EN");
const BUSINESS = { name: "Ike's Kitchen", startedOn: "2026-11-01", openingCashKobo: null, sells: "FOOD", paused: false, createdAt: "2026-11-01T08:00:00.000Z" };
const NOT_ON = { status: 404, body: { code: "NOT_FOUND", details: { reason: "NOT_TURNED_ON" } } };

const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = mockApi.fetch as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
  onlineManager.setOnline(true);
});

let client: QueryClient;
const withClient = (ui: ReactElement) => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return wrap(ui, client);
};
const inSetup = (ui: ReactElement, initial: Partial<SetupState> = {}) => withClient(<SetupProvider initial={initial}>{ui}</SetupProvider>);

function memoryStore(initial: Record<string, string> = {}): TourStore & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}

beforeEach(async () => {
  for (const k of Object.keys(mockApi.routes)) delete mockApi.routes[k];
  mockApi.calls.length = 0;
  mockApi.setOffline(false);
  onlineManager.setOnline(true);
  mockDiary.db = await openTestDiary();
  mockPush.mockClear();
  mockReplace.mockClear();
  mockRequestSync.mockClear();
  mockSignOut.mockClear();
  mockParams.value = {};
  goodDay(mockApi);
  mockApi.routes["GET /v1/me"] = () => ({ status: 200, body: { ...ME, useFor: "BOTH", toursSeen: ["home"] } });
  mockApi.routes["GET /v1/business"] = () => NOT_ON;
});
afterEach(async () => {
  await settleScreens();
  await mockDiary.db?.close().catch(() => undefined);
});

const press = async (id: string) => fireEvent.press(await screen.findByTestId(id));

describe("setup: your business (B2-SetupBusiness)", () => {
  it("My business: makes the business, THEN queues the money put in as Capital, then finishes setup (kept for the end, not in keys.me), then the first sale", async () => {
    const order: string[] = [];
    mockApi.routes["POST /v1/business"] = (body) => {
      order.push("create");
      return { status: 201, body: { ...BUSINESS, ...(body as object) } };
    };
    mockApi.routes["PATCH /v1/me"] = (body) => {
      order.push("stamp");
      return { status: 200, body: { ...ME, useFor: "BUSINESS", ...(body as object), onboardedAt: "2026-12-27T00:00:00.000Z" } };
    };
    mockRequestSync.mockImplementation(async () => void order.push("queue"));
    await render(inSetup(<BusinessSetup />, { answer: "BUSINESS" }));
    await fireEvent.changeText(await screen.findByTestId("setup-biz-name"), "Ike's Kitchen");
    await fireEvent.changeText(screen.getByTestId("setup-biz-started"), "1/11/2026");
    await press("setup-biz-chip-50000");
    await press("sells-FOOD");
    await press("setup-continue");
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/places"));
    expect(order).toEqual(["create", "queue", "stamp"]);
    expect(mockApi.called("POST /v1/business")[0].body).toEqual({ name: "Ike's Kitchen", startedOn: "2026-11-01", sells: "FOOD" });
    const outbox = await peek.outbox(mockDiary.db!);
    expect(outbox).toHaveLength(1);
    expect(outbox[0].payload).toMatchObject({ amountKobo: 5_000_000, businessKind: "CAPITAL_IN", businessCategory: null });
    expect(mockApi.called("PATCH /v1/me")[0].body).toEqual({ onboarded: true });
    // the gate must not leave setup before the first sale: the stamp's answer is held for the end, never put in keys.me here
    expect((client.getQueryData(keys.me) as { onboardedAt?: string } | undefined)?.onboardedAt).not.toBe("2026-12-27T00:00:00.000Z");
  });

  it("Both: on to your own money; setup is not finished here", async () => {
    mockApi.routes["POST /v1/business"] = () => ({ status: 201, body: BUSINESS });
    await render(inSetup(<BusinessSetup />, { answer: "BOTH" }));
    await fireEvent.changeText(await screen.findByTestId("setup-biz-name"), "Ike's Kitchen");
    await press("sells-OTHER"); // Other is the way out: no suggestions, still a business
    await press("setup-continue");
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/money"));
    expect(mockApi.called("POST /v1/business")[0].body).toMatchObject({ sells: "OTHER" });
    expect(mockApi.called("PATCH /v1/me")).toHaveLength(0);
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
  });

  it("no signal: says it needs a connection, keeps every box, saves nothing", async () => {
    await render(inSetup(<BusinessSetup />, { answer: "BUSINESS" }));
    await fireEvent.changeText(await screen.findByTestId("setup-biz-name"), "Ike's Kitchen");
    await fireEvent.changeText(screen.getByTestId("setup-biz-money"), "50000");
    await press("sells-BEAUTY");
    onlineManager.setOnline(false);
    await press("setup-continue");
    expect(await screen.findByText(O.bizNeedsConnection)).toBeTruthy();
    expect(screen.getByTestId("setup-biz-name").props.value).toBe("Ike's Kitchen");
    expect(screen.getByTestId("setup-biz-money").props.value).toBe("50000");
    expect(screen.getByTestId("sells-BEAUTY").props.accessibilityState).toMatchObject({ checked: true }); // the pick is kept too
    expect(mockApi.called("POST /v1/business")).toHaveLength(0);
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
  });

  it("a name too short, or a day it can't read, is asked about kindly; nothing is sent", async () => {
    await render(inSetup(<BusinessSetup />, { answer: "BUSINESS" }));
    await fireEvent.changeText(await screen.findByTestId("setup-biz-name"), "I");
    await press("sells-FOOD");
    await press("setup-continue");
    expect(await screen.findByText(EN.nameShort)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("setup-biz-name"), "Ike's Kitchen");
    await fireEvent.changeText(screen.getByTestId("setup-biz-started"), "last week");
    await press("setup-continue");
    expect(await screen.findByText(W.dayUnreadable)).toBeTruthy();
    expect(mockApi.called("POST /v1/business")).toHaveLength(0);
  });

  it("a problem: the boxes stay, and it says what to do", async () => {
    mockApi.routes["POST /v1/business"] = () => ({ status: 500, body: { code: "INTERNAL" } });
    await render(inSetup(<BusinessSetup />, { answer: "BUSINESS" }));
    await fireEvent.changeText(await screen.findByTestId("setup-biz-name"), "Ike's Kitchen");
    await press("sells-FOOD");
    await press("setup-continue");
    expect(await screen.findByTestId("setup-problem")).toBeTruthy();
    expect(screen.getByTestId("setup-biz-name").props.value).toBe("Ike's Kitchen");
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
  });

  it("loading: quiet blocks; already set up: says so and goes on", async () => {
    mockApi.routes["GET /v1/business"] = () => "hang";
    const first = await render(inSetup(<BusinessSetup />, { answer: "BOTH" }));
    expect(await screen.findByTestId("setup-loading")).toBeTruthy();
    await first.unmount();
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: BUSINESS });
    await render(inSetup(<BusinessSetup />, { answer: "BOTH" }));
    expect(await screen.findByText(O.bizAlready("Ike's Kitchen"))).toBeTruthy();
    expect(screen.queryByTestId("setup-biz-sells")).toBeNull(); // it already said what it sells
    await press("setup-continue");
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/money"));
    expect(mockApi.called("POST /v1/business")).toHaveLength(0);
    expect(mockApi.called("PATCH /v1/business")).toHaveLength(0);
  });

  it("what you sell is required (owner, 29 Dec 2026): Continue waits and says why; picking one lets it go", async () => {
    mockApi.routes["POST /v1/business"] = (body) => ({ status: 201, body: { ...BUSINESS, ...(body as object) } });
    await render(inSetup(<BusinessSetup />, { answer: "BOTH" }));
    await fireEvent.changeText(await screen.findByTestId("setup-biz-name"), "Ike's Kitchen");
    expect(screen.getByText(B.sellsLabel)).toBeTruthy();
    for (const s of ["FOOD", "FASHION", "BEAUTY", "PHONES_GADGETS", "PROVISIONS", "SERVICES", "OTHER"]) expect(screen.getByTestId(`sells-${s}`)).toBeTruthy();
    expect(screen.getByTestId("setup-continue").props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText(B.sellsHint)).toBeTruthy();
    await press("setup-continue");
    expect(mockApi.called("POST /v1/business")).toHaveLength(0);
    await press("sells-PHONES_GADGETS");
    expect(screen.queryByText(B.sellsHint)).toBeNull();
    await press("setup-continue");
    await waitFor(() => expect(mockApi.called("POST /v1/business")[0]?.body).toMatchObject({ sells: "PHONES_GADGETS" }));
  });

  it("the money is optional: '(optional)', and 'Skip, add it later' empties it so nothing is queued", async () => {
    mockApi.routes["POST /v1/business"] = (body) => ({ status: 201, body: { ...BUSINESS, ...(body as object) } });
    await render(inSetup(<BusinessSetup />, { answer: "BOTH" }));
    await fireEvent.changeText(await screen.findByTestId("setup-biz-name"), "Ike's Kitchen");
    expect(screen.getByText(`${O.bizMoney} ${B.optional}`)).toBeTruthy();
    await press("setup-biz-chip-250000");
    expect(screen.getByTestId("setup-biz-money").props.value).toBe("250000");
    await press("setup-biz-money-skip");
    expect(screen.getByTestId("setup-biz-money").props.value).toBe("");
    await press("sells-FOOD");
    await press("setup-continue");
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/money"));
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
  });

  it("a business made before the question (no answer): asked here too, and saved with PATCH before going on", async () => {
    let current = { ...BUSINESS, sells: null as string | null };
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: current });
    mockApi.routes["PATCH /v1/business"] = (body) => {
      current = { ...current, ...(body as object) };
      return { status: 200, body: current };
    };
    await render(inSetup(<BusinessSetup />, { answer: "BOTH" }));
    expect(await screen.findByText(O.bizAlready("Ike's Kitchen"))).toBeTruthy();
    expect(screen.getByTestId("setup-biz-sells")).toBeTruthy();
    expect(screen.getByTestId("setup-continue").props.accessibilityState).toMatchObject({ disabled: true });
    await press("sells-SERVICES");
    await press("setup-continue");
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/money"));
    expect(mockApi.called("PATCH /v1/business")[0].body).toEqual({ sells: "SERVICES" });
    expect(mockApi.called("POST /v1/business")).toHaveLength(0);
  });
});

describe("setup: the first sale (B2-FirstSale)", () => {
  const finished = { ...ME, useFor: "BUSINESS", onboardedAt: "2026-12-27T00:00:00.000Z" };
  // The first read answers; the re-read after setup never does, so what is in keys.me is what finishSetup put there.
  const firstReadOnly = () => {
    let n = 0;
    mockApi.routes["GET /v1/me"] = () => (n++ === 0 ? { status: 200, body: { ...ME, useFor: "BUSINESS", onboardedAt: null } } : "hang");
  };

  it("logs a sale as a business entry in the outbox, asks for a send, and ends setup through keys.me (never a route)", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: BUSINESS });
    firstReadOnly();
    await render(inSetup(<FirstSale />, { answer: "BUSINESS", finished: finished as never }));
    await fireEvent.changeText(await screen.findByTestId("sale-words"), "sold 15000");
    expect(screen.getByTestId("sale-amount").props.children).toBe("+₦15,000");
    expect(screen.getByTestId("sale-read").props.children).toBe(`${EN.kindSale} · Today`);
    await waitFor(() => expect(mockApi.called("GET /v1/business").length).toBeGreaterThan(0));
    await press("sale-log");
    await waitFor(() => expect(client.getQueryData(keys.me)).toMatchObject({ onboardedAt: finished.onboardedAt }));
    const outbox = await peek.outbox(mockDiary.db!);
    expect(outbox).toHaveLength(1);
    expect(outbox[0].payload).toMatchObject({ amountKobo: 1_500_000, businessKind: "SALE", businessCategory: null });
    expect(mockRequestSync).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("a cost asks what it was for; the words stay", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: BUSINESS });
    await render(inSetup(<FirstSale />, { answer: "BUSINESS" }));
    await press("sale-tab-cost");
    await fireEvent.changeText(await screen.findByTestId("sale-words"), "paid 6000");
    await waitFor(() => expect(mockApi.called("GET /v1/business").length).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 0));
    await press("sale-log");
    expect(await screen.findByText(O.costForNeeded)).toBeTruthy();
    expect(screen.getByTestId("sale-words").props.value).toBe("paid 6000");
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
  });

  it("nothing is queued for a business the server has not confirmed: back to the business screen", async () => {
    await render(inSetup(<FirstSale />, { answer: "BUSINESS" }));
    await fireEvent.changeText(await screen.findByTestId("sale-words"), "sold 15000");
    await waitFor(() => expect(mockApi.called("GET /v1/business").length).toBeGreaterThan(0));
    await press("sale-log");
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/business"));
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
  });

  it("I'll do it later: ends setup too", async () => {
    firstReadOnly();
    await render(inSetup(<FirstSale />, { answer: "BUSINESS", finished: finished as never }));
    expect(screen.getByText(B.saleSkip)).toBeTruthy();
    await press("sale-later");
    await waitFor(() => expect(client.getQueryData(keys.me)).toMatchObject({ onboardedAt: finished.onboardedAt }));
  });
});

describe("Settings › I run a business (B2-BusinessSettings)", () => {
  it("the row: shown only where Business mode exists, with the business's name, and opens the screen", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 404, body: { code: "NOT_FOUND" } }); // not on this server
    const first = await render(withClient(<BusinessSettingsRow lang="EN" />));
    await waitFor(() => expect(mockApi.called("GET /v1/business").length).toBeGreaterThan(0));
    expect(screen.queryByTestId("settings-business")).toBeNull();
    await first.unmount();
    mockApi.routes["GET /v1/business"] = () => NOT_ON;
    const second = await render(withClient(<BusinessSettingsRow lang="EN" />));
    expect(await screen.findByLabelText(`${EN.rowTitle}, ${EN.rowHintOff}`)).toBeTruthy();
    await second.unmount();
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: BUSINESS });
    await render(withClient(<BusinessSettingsRow lang="EN" />));
    expect(await screen.findByLabelText(`${EN.rowTitle}, Ike's Kitchen`)).toBeTruthy();
    await press("settings-business");
    expect(mockPush).toHaveBeenCalledWith("/business/settings");
  });

  it("turn it on: name, start day, cash; the use choice made first is saved with it", async () => {
    mockApi.routes["POST /v1/business"] = (body) => ({ status: 201, body: { ...BUSINESS, ...(body as object) } });
    mockApi.routes["PATCH /v1/me"] = (body) => ({ status: 200, body: { ...ME, ...(body as object) } });
    await render(withClient(<BusinessSettings />));
    await fireEvent.changeText(await screen.findByTestId("business-name"), "Ike's Kitchen");
    await fireEvent.changeText(screen.getByTestId("business-started"), "1/11/2026");
    await fireEvent.changeText(screen.getByTestId("business-cash"), "20k");
    await press("business-use-BUSINESS");
    // what it sells is required to turn it on
    await press("business-submit");
    expect(await screen.findByTestId("business-sells-problem")).toBeTruthy();
    expect(mockApi.called("POST /v1/business")).toHaveLength(0);
    await press("sells-PROVISIONS");
    expect(screen.queryByTestId("business-sells-problem")).toBeNull();
    await press("business-submit");
    expect(await screen.findByText(EN.turnedOn)).toBeTruthy();
    expect(mockApi.called("POST /v1/business")[0].body).toEqual({ name: "Ike's Kitchen", startedOn: "2026-11-01", sells: "PROVISIONS", openingCashKobo: 2_000_000 });
    await waitFor(() => expect(mockApi.called("PATCH /v1/me")[0]?.body).toEqual({ useFor: "BUSINESS" }));
  });

  it("change it, and turn it off and on again (entries kept)", async () => {
    let current = { ...BUSINESS };
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: current });
    mockApi.routes["PATCH /v1/business"] = (body) => {
      current = { ...current, ...(body as object) };
      return { status: 200, body: current };
    };
    await render(withClient(<BusinessSettings />));
    expect((await screen.findByTestId("business-name")).props.value).toBe("Ike's Kitchen");
    expect(screen.getByTestId("business-started").props.value).toBe("1/11/2026");
    await fireEvent.changeText(screen.getByTestId("business-name"), "Ike's Place");
    await press("business-submit");
    expect(await screen.findByText(EN.saved)).toBeTruthy();
    expect(mockApi.called("PATCH /v1/business")[0].body).toEqual({ name: "Ike's Place", startedOn: "2026-11-01", openingCashKobo: null, sells: "FOOD" });
    await press("business-turn-off");
    expect(await screen.findByTestId("business-paused-card")).toBeTruthy();
    await press("business-turn-on-again");
    expect(await screen.findByText(EN.turnedOnAgain)).toBeTruthy();
    expect(mockApi.called("PATCH /v1/business").map((c) => c.body)).toEqual([expect.anything(), { paused: true }, { paused: false }]);
  });

  it("a problem keeps what was typed and says what to do", async () => {
    mockApi.routes["POST /v1/business"] = () => ({ status: 500, body: { code: "INTERNAL" } });
    await render(withClient(<BusinessSettings />));
    await fireEvent.changeText(await screen.findByTestId("business-name"), "Ike's Kitchen");
    await press("sells-FOOD");
    await press("business-submit");
    await waitFor(() => expect(mockApi.called("POST /v1/business")).toHaveLength(1));
    expect(screen.getByTestId("business-name").props.value).toBe("Ike's Kitchen");
  });

  it("what it sells can be changed in Business settings (and saved with the rest)", async () => {
    let current = { ...BUSINESS };
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: current });
    mockApi.routes["PATCH /v1/business"] = (body) => {
      current = { ...current, ...(body as object) };
      return { status: 200, body: current };
    };
    await render(withClient(<BusinessSettings />));
    expect((await screen.findByTestId("sells-FOOD")).props.accessibilityState).toMatchObject({ selected: true });
    await press("sells-FASHION");
    await press("business-submit");
    expect(await screen.findByText(EN.saved)).toBeTruthy();
    expect(mockApi.called("PATCH /v1/business")[0].body).toMatchObject({ sells: "FASHION" });
  });

  it("choosing 'My spending' while it is on asks first, then turns it off", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: BUSINESS });
    mockApi.routes["PATCH /v1/business"] = (body) => ({ status: 200, body: { ...BUSINESS, ...(body as object) } });
    mockApi.routes["PATCH /v1/me"] = (body) => ({ status: 200, body: { ...ME, ...(body as object) } });
    await render(withClient(<BusinessSettings />));
    await press("business-use-PERSONAL");
    expect(await screen.findByTestId("business-use-ask")).toBeTruthy();
    expect(mockApi.called("PATCH /v1/business")).toHaveLength(0);
    await press("business-use-off-yes");
    await waitFor(() => expect(mockApi.called("PATCH /v1/me")[0]?.body).toEqual({ useFor: "PERSONAL" }));
    expect(mockApi.called("PATCH /v1/business")[0].body).toEqual({ paused: true });
  });

  it("business only: 'Track your own spending too' switches to Both; with Both chosen it says what the switch does", async () => {
    mockApi.routes["GET /v1/me"] = () => ({ status: 200, body: { ...ME, useFor: "BUSINESS", toursSeen: ["home"] } });
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: BUSINESS });
    mockApi.routes["PATCH /v1/me"] = (body) => ({ status: 200, body: { ...ME, ...(body as object) } });
    await render(withClient(<BusinessSettings />));
    expect(await screen.findByText(S.settingsTitle)).toBeTruthy();
    expect(screen.queryByTestId("business-use-note")).toBeNull();
    await press("business-track-own");
    await waitFor(() => expect(mockApi.called("PATCH /v1/me")[0]?.body).toEqual({ useFor: "BOTH" }));
    expect(mockApi.called("PATCH /v1/business")).toHaveLength(0);
  });

  it("a server without Business mode sends them back to Settings", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 404, body: { code: "NOT_FOUND" } });
    await render(withClient(<BusinessSettings />));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/settings"));
  });
});

describe("'Business mode is new' (B2-Announce)", () => {
  it("once, for someone settled in with no business; Set up opens the business settings and it never shows again", async () => {
    const store = memoryStore();
    await render(withClient(<BusinessAnnouncement store={store} delayMs={0} />));
    expect(await screen.findByText(EN.announceIntro)).toBeTruthy();
    expect(screen.getByTestId("business-announce-banner", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("+₦12,500 today", { includeHiddenElements: true })).toBeTruthy();
    await press("business-announce-cta");
    expect(mockPush).toHaveBeenCalledWith("/business/settings");
    expect(JSON.parse(store.data["pp-announce-business:user-ada"])).toEqual({ done: true });
  });

  it("not before the Home tour, not with a business, not where the server lacks it, not twice", async () => {
    const cases: [string, () => void, TourStore][] = [
      ["tour not seen", () => (mockApi.routes["GET /v1/me"] = () => ({ status: 200, body: { ...ME, toursSeen: [] } })), memoryStore()],
      ["has a business", () => (mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: { ...BUSINESS, paused: true } })), memoryStore()],
      ["not on this server", () => (mockApi.routes["GET /v1/business"] = () => ({ status: 404, body: { code: "NOT_FOUND" } })), memoryStore()],
      ["seen", () => undefined, memoryStore({ "pp-announce-business:user-ada": JSON.stringify({ done: true }) })],
    ];
    for (const [, setUp, store] of cases) {
      mockApi.routes["GET /v1/me"] = () => ({ status: 200, body: { ...ME, toursSeen: ["home"] } });
      mockApi.routes["GET /v1/business"] = () => NOT_ON;
      setUp();
      const r = await render(withClient(<BusinessAnnouncement store={store} delayMs={0} />));
      await waitFor(() => expect(mockApi.called("GET /v1/business").length).toBeGreaterThan(0));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(screen.queryByText(EN.announceIntro)).toBeNull();
      await r.unmount();
      mockApi.calls.length = 0;
    }
  });
});

describe("'Use that account instead' (B2-OtherAccount)", () => {
  it("signs this new account out (nothing deleted) and remembers to open the business settings after the next sign-in", async () => {
    const store = memoryStore();
    await render(withClient(<OtherAccountLink lang="EN" deps={{ store, unsent: async () => 0, signOut: mockSignOut }} />));
    await press("setup-other-account");
    expect(await screen.findByText(W.otherBody)).toBeTruthy();
    await press("other-account-go");
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
    expect(store.data[OPEN_BUSINESS_SETTINGS_KEY]).toBe("1");
    expect(mockApi.calls.filter((c) => c.route.startsWith("DELETE"))).toEqual([]);
  });

  it("with entries still waiting to send, it stays signed in and says so", async () => {
    await createEntry(mockDiary.db!, { type: "EXPENSE", amountKobo: 1000, occurredAt: new Date().toISOString(), note: "" });
    const store = memoryStore();
    await render(withClient(<OtherAccountLink lang="EN" deps={{ store, signOut: mockSignOut }} />));
    await press("setup-other-account");
    await press("other-account-go");
    expect(await screen.findByText(W.otherNotEmpty)).toBeTruthy();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(store.data[OPEN_BUSINESS_SETTINGS_KEY]).toBeUndefined();
  });
});
