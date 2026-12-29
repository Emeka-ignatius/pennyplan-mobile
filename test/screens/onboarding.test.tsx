// Setup screens (P1-Onboard1 to 4, and Both's own-money screen): the normal path, loading, no signal, and a save that
// did not go through. What was typed or chosen is never lost, and finishing moves the gate (keys.me), never a route.
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SetupProvider, type SetupState } from "@/components/onboarding/setup-context";
import { ToastProvider } from "@/components/ui/toast";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import { onboardingText } from "@/lib/messages-native/onboarding-copy";
import type { BusinessState, Me } from "@/lib/queries/onboarding";
import { ApiProblem } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: (...a: unknown[]) => mockBack(...a), replace: jest.fn() },
}));

const mockApi = {
  saveMe: jest.fn(),
  listAccounts: jest.fn(),
  createAccount: jest.fn(),
  readText: jest.fn(),
  confirmCapture: jest.fn(),
};
jest.mock("@/lib/queries/onboarding", () => ({
  ...jest.requireActual("@/lib/queries/onboarding"),
  saveMe: (...a: unknown[]) => mockApi.saveMe(...a),
  listAccounts: (...a: unknown[]) => mockApi.listAccounts(...a),
  createAccount: (...a: unknown[]) => mockApi.createAccount(...a),
  readText: (...a: unknown[]) => mockApi.readText(...a),
  confirmCapture: (...a: unknown[]) => mockApi.confirmCapture(...a),
}));

const mockCreateEntry = jest.fn();
const mockRemoveEntry = jest.fn();
jest.mock("@/lib/offline-sync/outbox", () => ({
  createEntry: (...a: unknown[]) => mockCreateEntry(...a),
  removeEntry: (...a: unknown[]) => mockRemoveEntry(...a),
}));
jest.mock("@/lib/offline-sync/runtime", () => ({
  getDb: async () => ({ fake: "db" }),
}));
// The screen asks for a send (`requestSync`) and never sends itself. This stand-in plays the sync: when `reaches` is true, a request
// marks the entry sent in the diary and tells the listeners, as a cycle that sent something does.
const mockSync = { reaches: true, synced: new Set<string>(), listeners: new Set<() => void>() };
const mockRequestSync = jest.fn(async () => {
  if (!mockSync.reaches) return;
  for (const id of mockCreatedIds) mockSync.synced.add(id);
  for (const listener of [...mockSync.listeners]) listener();
});
const mockCreatedIds: string[] = [];
jest.mock("@/lib/auth/phone", () => ({
  requestSync: () => mockRequestSync(),
  subscribeSyncChanges: (listener: () => void) => {
    mockSync.listeners.add(listener);
    return () => mockSync.listeners.delete(listener);
  },
}));
// The real watch, with its stop functions kept so each test ends it (it waits up to a minute for a send, past the test's end).
const mockWatches: (() => void)[] = [];
jest.mock("@/components/onboarding/first-spend-save", () => {
  const actual = jest.requireActual("@/components/onboarding/first-spend-save");
  return {
    ...actual,
    whenSynced: (...a: Parameters<typeof actual.whenSynced>) => {
      const stop = actual.whenSynced(...a);
      mockWatches.push(stop);
      return stop;
    },
  };
});
jest.mock("@/lib/offline-sync/read", () => ({
  getEntry: async (_db: unknown, id: string) => (mockCreatedIds.includes(id) ? { id, deleted: false, synced: mockSync.synced.has(id) } : null),
}));

/* eslint-disable import/first */
import Channels from "@/app/onboarding/channels";
import FirstSpend from "@/app/onboarding/first";
import AboutYou from "@/app/onboarding/index";
import Income from "@/app/onboarding/income";
import OwnMoney from "@/app/onboarding/money";
import SalesPlaces from "@/app/onboarding/places";
/* eslint-enable import/first */

const EN = onboardingText("EN");
const PCM = onboardingText("PCM");
const B = businessOnboardingCopy("EN");
const ME: Me = {
  id: "u1",
  email: "ada@example.com",
  phone: null,
  name: "Ada",
  bankNames: [],
  toursSeen: [],
  image: null,
  role: "USER",
  language: "EN",
  incomePattern: null,
  useFor: null,
  onboardedAt: null,
  timezone: "Africa/Lagos",
  createdAt: "2026-12-26T08:00:00.000Z",
};
const NO_BUSINESS_MODE: BusinessState = { available: false, business: null };
const BUSINESS_MODE: BusinessState = { available: true, business: null };
const offline = () => new ApiProblem({ status: 0, offline: true });

const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 0 } };
let client: QueryClient;

function wrap(ui: ReactElement, { me = ME, business = NO_BUSINESS_MODE, setup }: { me?: Me | null; business?: BusinessState | null; setup?: Partial<SetupState> } = {}) {
  client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity, retry: false } } });
  if (me) client.setQueryData(keys.me, me);
  if (business) client.setQueryData(keys.business, business);
  client.setQueryData(keys.whatsapp, { available: true, consent: false, linked: false, phoneMasked: null });
  return (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ToastProvider>
          <SetupProvider initial={setup}>{ui}</SetupProvider>
        </ToastProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const disabled = (testID: string) => screen.getByTestId(testID).props.accessibilityState?.disabled === true;

beforeEach(() => {
  jest.clearAllMocks();
  onlineManager.setOnline(true);
  mockApi.saveMe.mockImplementation(async (changes: object) => ({ ...ME, ...changes }));
  mockApi.listAccounts.mockResolvedValue([]);
  mockApi.createAccount.mockImplementation(async (body: { name: string }) => ({ id: `id-${body.name}`, name: body.name }));
  mockApi.confirmCapture.mockResolvedValue({});
  mockCreateEntry.mockImplementation(async (_db: unknown, input: object) => {
    mockCreatedIds.push("entry-1");
    return { id: "entry-1", ...input };
  });
  mockSync.reaches = true;
  mockSync.synced.clear();
  mockSync.listeners.clear();
  mockCreatedIds.length = 0;
});
afterEach(() => {
  for (const stop of mockWatches.splice(0)) stop();
  client?.clear();
});
afterAll(() => onlineManager.setOnline(true));

describe("P1-Onboard1: name, language, use", () => {
  it("fills in the name the account has, offers the web's languages, and goes on to how money comes in", async () => {
    await render(wrap(<AboutYou />));
    expect(screen.getByTestId("setup-name").props.value).toBe("Ada");
    expect(screen.getByText("1 of 4")).toBeTruthy();
    // the web's list, in its order (lib/i18n/languages.ts), each in its own name with its own sample
    for (const code of ["EN", "PCM", "IG", "YO", "HA"]) expect(screen.getByTestId(`setup-language-${code}`)).toBeTruthy();
    expect(screen.getByText("Yorùbá")).toBeTruthy();
    expect(screen.getByText("Kí lo ná?")).toBeTruthy();
    expect(screen.queryByText(EN.useTitle)).toBeNull(); // Business mode is off on this server: nobody is asked

    await fireEvent.press(screen.getByTestId("setup-language-PCM"));
    await fireEvent.press(screen.getByTestId("setup-continue"));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/income"));
    expect(mockApi.saveMe).toHaveBeenCalledWith({ name: "Ada", language: "PCM" });
    // the answer goes into the cache, but setup is not finished, so the gate stays here
    expect(client.getQueryData<Me>(keys.me)).toMatchObject({ language: "PCM", incomePattern: null });
  });

  it("Yorùbá is saved as the API's own value (YO), and the next screens read the web's reviewed Yoruba, English for the rest", async () => {
    await render(wrap(<AboutYou />));
    await fireEvent.press(screen.getByTestId("setup-language-YO"));
    await fireEvent.press(screen.getByTestId("setup-continue"));
    await waitFor(() => expect(mockApi.saveMe).toHaveBeenCalledWith({ name: "Ada", language: "YO" }));
    expect(client.getQueryData<Me>(keys.me)).toMatchObject({ language: "YO" });
    expect(onboardingText("YO").checkThenLog).toBe(EN.checkThenLog); // mobile-only line: English
  });

  it("asks what PennyPlan is for where Business mode is on: Continue waits for an answer, and Both goes to the business", async () => {
    await render(wrap(<AboutYou />, { business: BUSINESS_MODE }));
    expect(screen.getByText(EN.useTitle)).toBeTruthy();
    expect(disabled("setup-continue")).toBe(true);
    expect(screen.queryByTestId("setup-other-account")).toBeNull();
    await fireEvent.press(screen.getByTestId("setup-use-BOTH"));
    expect(screen.getByTestId("setup-other-account")).toBeTruthy(); // B3-Start: offered for Both too, not only My business
    expect(disabled("setup-continue")).toBe(false);
    await fireEvent.press(screen.getByTestId("setup-continue"));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/business"));
    expect(mockApi.saveMe).toHaveBeenCalledWith({ name: "Ada", language: "EN", useFor: "BOTH" });
  });

  it("an empty name asks for one, and nothing is sent", async () => {
    await render(wrap(<AboutYou />, { me: { ...ME, name: null } }));
    await fireEvent.press(screen.getByTestId("setup-continue"));
    expect(await screen.findByText(EN.nameNeeded)).toBeTruthy();
    expect(mockApi.saveMe).not.toHaveBeenCalled();
  });

  it("with no signal, says what was chosen is still here and keeps the typed name", async () => {
    mockApi.saveMe.mockRejectedValueOnce(offline());
    await render(wrap(<AboutYou />));
    await fireEvent.changeText(screen.getByTestId("setup-name"), "Adaeze");
    await fireEvent.press(screen.getByTestId("setup-continue"));
    expect(await screen.findByText(EN.couldNotSave)).toBeTruthy();
    expect(screen.getByTestId("setup-name").props.value).toBe("Adaeze");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("shows calm blocks while the account is still being read", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (() => new Promise(() => undefined)) as typeof fetch; // never answers
    try {
      await render(wrap(<AboutYou />, { me: null }));
      expect(screen.getByTestId("setup-loading")).toBeTruthy();
      expect(screen.queryByTestId("setup-continue")).toBeNull();
    } finally {
      globalThis.fetch = original;
    }
  });

  it("speaks Pidgin to someone who already chose it", async () => {
    await render(wrap(<AboutYou />, { me: { ...ME, language: "PCM" } }));
    expect(screen.getByText(PCM.nameTitle)).toBeTruthy();
  });

  it("business only, left after the business was made: stamps setup quietly and opens where sales and costs go (B3, 3 of 4)", async () => {
    await render(wrap(<AboutYou />, { me: { ...ME, useFor: "BUSINESS" }, business: { available: true, business: { name: "Ike's Kitchen", startedOn: "2026-12-01", openingCashKobo: null, sells: "FOOD", paused: false, createdAt: "2026-12-26T08:00:00.000Z" } } }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/places"));
    expect(mockApi.saveMe).toHaveBeenCalledWith({ onboarded: true });
  });

  it("Both, left before the business was made: opens the business screen", async () => {
    await render(wrap(<AboutYou />, { me: { ...ME, useFor: "BOTH" }, business: BUSINESS_MODE }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/business"));
    expect(mockApi.saveMe).not.toHaveBeenCalled();
  });
});

describe("P1-Onboard2: how money comes in", () => {
  it("Continue waits for a choice, then goes to where money lives; Back goes back", async () => {
    await render(wrap(<Income />, { setup: { name: "Ada" } }));
    expect(screen.getByText(EN.incomeTitle("Ada"))).toBeTruthy();
    expect(screen.getByText("2 of 4")).toBeTruthy();
    expect(disabled("setup-continue")).toBe(true);
    await fireEvent.press(screen.getByTestId("setup-income-DAILY"));
    await fireEvent.press(screen.getByTestId("setup-continue"));
    expect(mockPush).toHaveBeenCalledWith("/onboarding/channels");
    expect(mockApi.saveMe).not.toHaveBeenCalled(); // saved with the channels, last
    await fireEvent.press(screen.getByTestId("setup-back"));
    expect(mockBack).toHaveBeenCalled();
  });

  it("speaks the language chosen on screen 1", async () => {
    await render(wrap(<Income />, { setup: { name: "Ada", language: "PCM" } }));
    expect(screen.getByText(PCM.incomeTitle("Ada"))).toBeTruthy();
  });
});

describe("P1-Onboard3: where money lives", () => {
  it("keeps the places picked (a bank typed in Banks stays a bank), and Finish setup opens Setting up, which saves them", async () => {
    await render(wrap(<Channels />, { setup: { name: "Ada", income: "WEEKLY" } }));
    await fireEvent.press(screen.getByTestId("setup-channel-OPay"));
    await fireEvent.press(screen.getByTestId("setup-add-BANK"));
    await fireEvent.changeText(screen.getByTestId("setup-add-input"), "Globus Bank");
    await fireEvent.press(screen.getByTestId("setup-add-save"));
    expect(screen.getByTestId("setup-picked").props.children).toBe(EN.picked(["OPay", "Globus Bank"]));

    await fireEvent.press(screen.getByTestId("setup-finish"));
    expect(mockPush).toHaveBeenCalledWith("/onboarding/setting-up");
    // the saving happens on Setting up (test/screens/setting-up.test.tsx), not here
    expect(mockApi.createAccount).not.toHaveBeenCalled();
    expect(mockApi.saveMe).not.toHaveBeenCalled();
    expect(client.getQueryData<Me>(keys.me)?.incomePattern).toBeNull();
  });

  it("with no answer to how money comes in yet, goes back for it", async () => {
    await render(wrap(<Channels />, { setup: { income: null } }));
    await fireEvent.press(screen.getByTestId("setup-finish"));
    expect(mockBack).toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("a name too short to be a place asks for a longer one", async () => {
    await render(wrap(<Channels />, { setup: { income: "DAILY" } }));
    await fireEvent.press(screen.getByTestId("setup-add-WALLET"));
    await fireEvent.changeText(screen.getByTestId("setup-add-input"), "P");
    await fireEvent.press(screen.getByTestId("setup-add-save"));
    expect(await screen.findByText(EN.addNeedsName)).toBeTruthy();
    expect(screen.getByTestId("setup-add-input").props.value).toBe("P");
  });

  it("nothing picked is fine: it says so, and finishing still works", async () => {
    await render(wrap(<Channels />, { setup: { income: "MONTHLY" } }));
    expect(screen.getByText(EN.picked([]))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("setup-finish"));
    expect(mockPush).toHaveBeenCalledWith("/onboarding/setting-up");
  });
});

describe("Both: money in, and where it lives (B3-BothStep3)", () => {
  it("needs how money comes in; every place shows at once and none is needed; then Setting up (which saves them)", async () => {
    await render(wrap(<OwnMoney />, { setup: { answer: "BOTH" } }));
    expect(screen.getByText("3 of 4")).toBeTruthy();
    expect(screen.getByText(B.bothTitle)).toBeTruthy();
    expect(disabled("setup-continue")).toBe(true);
    expect(screen.getByText(EN.picked([]))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("setup-channel-GTBank"));
    await fireEvent.press(screen.getByTestId("setup-channel-Cash"));
    expect(screen.getByText(EN.picked(["GTBank", "Cash"]))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("setup-income-IRREGULAR"));
    await fireEvent.press(screen.getByTestId("setup-continue"));
    expect(mockPush).toHaveBeenCalledWith("/onboarding/setting-up");
    expect(mockApi.createAccount).not.toHaveBeenCalled(); // Setting up saves them
    expect(mockApi.saveMe).not.toHaveBeenCalled();
  });

  it("a place typed with Add another is picked", async () => {
    await render(wrap(<OwnMoney />, { setup: { answer: "BOTH" } }));
    await fireEvent.press(screen.getByTestId("setup-add-OFF"));
    await fireEvent.changeText(screen.getByTestId("setup-add-input"), "Paga");
    await fireEvent.press(screen.getByTestId("setup-add-save"));
    expect(screen.getByText(EN.picked(["Paga"]))).toBeTruthy();
  });
});

describe("My business: where sales and costs go (B3-Channels)", () => {
  it("3 of 4, the business words, nothing needed, then Setting up", async () => {
    await render(wrap(<SalesPlaces />, { setup: { answer: "BUSINESS" } }));
    expect(screen.getByText("3 of 4")).toBeTruthy();
    expect(screen.getByText(B.placesTitle)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("setup-channel-OPay"));
    expect(screen.getByText(EN.picked(["OPay"]))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("setup-continue"));
    expect(mockPush).toHaveBeenCalledWith("/onboarding/setting-up");
  });
});

describe("P1-Onboard4: the first spend", () => {
  const FINISHED: Me = { ...ME, incomePattern: "DAILY" };
  const capture = { id: "cap1", draft: { amountKobo: 50_000, type: "EXPENSE", category: { id: "cat_airtime_data", key: "airtime_data", name: "Airtime", matched: "airtime" }, accountId: null, accountHint: null, occurredAt: new Date().toISOString(), note: "airtime", counterparty: null, confidence: 0.9, level: "high", reasons: [], canSave: true } };
  const setup = { name: "Ada", income: "DAILY" as const, picked: [], accounts: [], finished: FINISHED };

  it("reads what is typed, shows how, logs it on the phone, and finishing moves the gate", async () => {
    mockApi.readText.mockResolvedValue(capture);
    await render(wrap(<FirstSpend />, { setup }));
    expect(screen.getByText(EN.welcome("Ada"))).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("first-spend-input"), "airtime 500");
    expect(await screen.findByTestId("first-spend-card", {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByText("Airtime")).toBeTruthy();
    expect(screen.getByText("₦500")).toBeTruthy();
    expect(screen.getByText(EN.checkThenLog)).toBeTruthy();

    await fireEvent.press(screen.getByTestId("first-spend-log"));
    await waitFor(() => expect(client.getQueryData<Me>(keys.me)?.incomePattern).toBe("DAILY"));
    expect(mockCreateEntry).toHaveBeenCalledWith({ fake: "db" }, expect.objectContaining({ amountKobo: 50_000, categoryId: "cat_airtime_data", type: "EXPENSE" }));
    expect(mockApi.readText).toHaveBeenCalledTimes(1); // the read-back on screen is what is saved
    await waitFor(() => expect(mockApi.confirmCapture).toHaveBeenCalledWith("cap1", "entry-1"));
    expect(await screen.findByText("Saved")).toBeTruthy(); // reached the account
    expect(mockRequestSync).toHaveBeenCalledTimes(1); // asked for a send once; never sent itself
    expect(mockSync.listeners.size).toBe(0); // stopped watching once it was sent
  });

  it("with no signal: no read-back, a calm line, and Log it still saves on the phone", async () => {
    mockSync.reaches = false;
    onlineManager.setOnline(false);
    await render(wrap(<FirstSpend />, { setup }));
    await fireEvent.changeText(screen.getByTestId("first-spend-input"), "bus 300");
    expect(screen.getByText(EN.firstOffline)).toBeTruthy();
    mockApi.readText.mockRejectedValue(offline());
    await fireEvent.press(screen.getByTestId("first-spend-log"));
    await waitFor(() => expect(mockCreateEntry).toHaveBeenCalledWith({ fake: "db" }, expect.objectContaining({ amountKobo: 30_000, note: "bus 300" })));
    await waitFor(() => expect(client.getQueryData<Me>(keys.me)?.incomePattern).toBe("DAILY"));
    expect(await screen.findByText("Saved on your phone")).toBeTruthy();
    expect(mockRequestSync).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Saved")).toBeNull();
    expect(mockApi.confirmCapture).not.toHaveBeenCalled();
  });

  it("saved with no signal, then sent by a later sync: the \"Saved\" toast still comes, once", async () => {
    mockApi.readText.mockResolvedValue(capture);
    mockSync.reaches = false;
    await render(wrap(<FirstSpend />, { setup }));
    await fireEvent.changeText(screen.getByTestId("first-spend-input"), "airtime 500");
    expect(await screen.findByTestId("first-spend-card", {}, { timeout: 3000 })).toBeTruthy();
    await fireEvent.press(screen.getByTestId("first-spend-log"));
    expect(await screen.findByText("Saved on your phone")).toBeTruthy();
    await waitFor(() => expect(client.getQueryData<Me>(keys.me)?.incomePattern).toBe("DAILY"));
    expect(mockRequestSync).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Saved")).toBeNull();

    mockSync.synced.add("entry-1"); // the signal came back and the triggers sent it
    for (const listener of [...mockSync.listeners]) listener();
    expect(await screen.findByText("Saved")).toBeTruthy();
    await waitFor(() => expect(mockApi.confirmCapture).toHaveBeenCalledWith("cap1", "entry-1"));
    expect(mockSync.listeners.size).toBe(0);
  });

  it("no amount in the words asks for one, saves nothing, and keeps the words", async () => {
    mockApi.readText.mockResolvedValue({ ...capture, draft: { ...capture.draft, amountKobo: null, canSave: false } });
    await render(wrap(<FirstSpend />, { setup }));
    await fireEvent.changeText(screen.getByTestId("first-spend-input"), "airtime");
    await fireEvent.press(screen.getByTestId("first-spend-log"));
    expect(await screen.findByText(EN.needsAmount)).toBeTruthy();
    expect(mockCreateEntry).not.toHaveBeenCalled();
    expect(screen.getByTestId("first-spend-input").props.value).toBe("airtime");
    expect(client.getQueryData<Me>(keys.me)?.incomePattern).toBeNull();
  });

  it("a phone that could not save says so kindly and keeps the words", async () => {
    mockApi.readText.mockResolvedValue(capture);
    mockCreateEntry.mockRejectedValueOnce(new Error("disk full"));
    await render(wrap(<FirstSpend />, { setup }));
    await fireEvent.changeText(screen.getByTestId("first-spend-input"), "airtime 500");
    await fireEvent.press(screen.getByTestId("first-spend-log"));
    expect(await screen.findByTestId("setup-problem")).toBeTruthy();
    expect(screen.getByTestId("first-spend-input").props.value).toBe("airtime 500");
    expect(client.getQueryData<Me>(keys.me)?.incomePattern).toBeNull();
  });

  it("I'll do it later ends setup without an entry", async () => {
    await render(wrap(<FirstSpend />, { setup }));
    await fireEvent.press(screen.getByTestId("first-spend-later"));
    await waitFor(() => expect(client.getQueryData<Me>(keys.me)?.incomePattern).toBe("DAILY"));
    expect(mockCreateEntry).not.toHaveBeenCalled();
  });

  it("mentions WhatsApp only when it is set up and not linked", async () => {
    await render(wrap(<FirstSpend />, { setup }));
    expect(screen.getByTestId("first-spend-whatsapp")).toBeTruthy();
  });
});
