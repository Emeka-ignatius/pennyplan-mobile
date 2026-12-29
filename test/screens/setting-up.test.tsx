// P1-SettingUp: the screen that does the personal setup while showing it being built. Ticks follow what really finished,
// the build-up shows for at least REVEAL_AT.ready, a stop keeps every pick and "Try again" does only what did not
// finish, the button shows only when all is done, one tap goes on once, and with animations off nothing waits.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useEffect, type ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { CHANNELS } from "@/components/onboarding/channels";
import { SetupProvider, useSetup, type SetupState } from "@/components/onboarding/setup-context";
import { REVEAL_AT } from "@/components/onboarding/use-setting-up";
import { Text } from "@/components/ui/text";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import { onboardingText } from "@/lib/messages-native/onboarding-copy";
import type { Me } from "@/lib/queries/onboarding";
import { ApiProblem } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockPreventRemove = jest.fn();
jest.mock("expo-router", () => {
  const { useEffect: useMountEffect } = jest.requireActual("react");
  return {
    router: { push: (...a: unknown[]) => mockPush(...a), back: (...a: unknown[]) => mockBack(...a), replace: jest.fn() },
    usePreventRemove: (on: boolean) => mockPreventRemove(on),
    useFocusEffect: (effect: () => void) => useMountEffect(effect, [effect]),
  };
});

const mockApi = { saveMe: jest.fn(), listAccounts: jest.fn(), createAccount: jest.fn(), categories: jest.fn() };
jest.mock("@/lib/queries/onboarding", () => ({
  ...jest.requireActual("@/lib/queries/onboarding"),
  saveMe: (...a: unknown[]) => mockApi.saveMe(...a),
  listAccounts: (...a: unknown[]) => mockApi.listAccounts(...a),
  createAccount: (...a: unknown[]) => mockApi.createAccount(...a),
}));
jest.mock("@/lib/queries/lookups", () => ({
  categoriesQuery: { queryKey: ["categories"], queryFn: () => mockApi.categories() },
}));
const mockMotion = { calm: false };
jest.mock("@/components/onboarding/use-setting-up", () => ({
  ...jest.requireActual("@/components/onboarding/use-setting-up"),
  useCalmMotion: () => mockMotion.calm,
}));

/* eslint-disable import/first */
import SettingUp from "@/app/onboarding/setting-up";
/* eslint-enable import/first */

const EN = onboardingText("EN");
const B = businessOnboardingCopy("EN");
const opay = CHANNELS.find((c) => c.name === "OPay")!;
const access = CHANNELS.find((c) => c.name === "Access")!;
const cash = CHANNELS.find((c) => c.name === "Cash")!;
const ME = { id: "u1", name: "Ada", language: "EN", incomePattern: null, onboardedAt: null, useFor: null, toursSeen: [] } as unknown as Me;
const offline = () => new ApiProblem({ status: 0, offline: true });
const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 0 } };

/** A promise the test settles by hand, to hold a step in flight. */
function later<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Shows what the setup state holds, so a test can see what the first-spend screen will get. */
let seen: Pick<SetupState, "picked" | "accounts" | "finished"> | null = null;
function Probe() {
  const s = useSetup();
  useEffect(() => {
    seen = { picked: s.picked, accounts: s.accounts, finished: s.finished };
  });
  return <Text>{""}</Text>;
}

let client: QueryClient;
function wrap(ui: ReactElement, setup: Partial<SetupState> = { name: "Ada Obi", income: "DAILY", picked: [opay, access, cash] }) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  client.setQueryData(keys.me, ME);
  return (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <SetupProvider initial={setup}>
          {ui}
          <Probe />
        </SetupProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const tick = (step: string) => screen.queryByTestId(`setting-up-${step}-tick`);
const advance = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const flush = () => act(async () => undefined);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockMotion.calm = false;
  seen = null;
  mockApi.listAccounts.mockResolvedValue([]);
  mockApi.createAccount.mockImplementation(async (b: { name: string }) => ({ id: `id-${b.name}`, name: b.name }));
  mockApi.categories.mockResolvedValue([{ id: "cat_food", name: "Food" }]);
  mockApi.saveMe.mockImplementation(async (changes: object) => ({ ...ME, ...changes }));
});
afterEach(() => {
  client?.clear();
  jest.useRealTimers();
});

it("greets by first name, names the places picked, and shows 3 of 4 done", async () => {
  await render(wrap(<SettingUp />));
  expect(screen.getByText(EN.settingUpTitle("Ada"))).toBeTruthy();
  expect(screen.getByText("Adding OPay, Access and Cash")).toBeTruthy();
  expect(screen.getByText(EN.settingUpProgress(3, 4))).toBeTruthy();
  // the card is a picture: hidden from screen readers
  expect(screen.getByTestId("setting-up-card", { includeHiddenElements: true }).props.importantForAccessibility).toBe("no-hide-descendants");
  await advance(3000);
});

it("does the work in the old order, keeps the results for the first spend, and never moves the gate", async () => {
  await render(wrap(<SettingUp />));
  await advance(3000);
  expect(mockApi.listAccounts).toHaveBeenCalledTimes(1);
  expect(mockApi.createAccount.mock.calls.map((c) => c[0])).toEqual([
    { name: "OPay", type: "WALLET" },
    { name: "Access", type: "BANK" },
    { name: "Cash", type: "CASH" },
  ]);
  expect(mockApi.categories).toHaveBeenCalledTimes(1);
  expect(mockApi.saveMe).toHaveBeenCalledTimes(1);
  expect(mockApi.saveMe).toHaveBeenCalledWith({ incomePattern: "DAILY" });
  // income last: after every place
  expect(mockApi.saveMe.mock.invocationCallOrder[0]).toBeGreaterThan(Math.max(...mockApi.createAccount.mock.invocationCallOrder));
  expect(seen?.accounts.map((a) => a.name)).toEqual(["OPay", "Access", "Cash"]);
  expect(seen?.finished?.incomePattern).toBe("DAILY");
  expect(client.getQueryData<Me>(keys.me)?.incomePattern).toBeNull();
});

it("a tick waits for its step to really finish, even after its moment has passed", async () => {
  const places = later<{ id: string; name: string }[]>();
  mockApi.listAccounts.mockReturnValueOnce(places.promise);
  await render(wrap(<SettingUp />));
  await advance(REVEAL_AT.ready + 500);
  expect(tick("places")).toBeNull();
  expect(screen.getByTestId("setting-up-places").props.accessibilityLabel).toBe(`Adding OPay, Access and Cash, ${EN.settingUpRowState.working}`);
  expect(screen.getByTestId("setting-up-categories").props.accessibilityLabel).toContain(EN.settingUpRowState.waiting);
  expect(mockApi.categories).not.toHaveBeenCalled();
  expect(screen.queryByTestId("setting-up-next")).toBeNull();

  await act(async () => places.resolve([]));
  await flush();
  expect(tick("places")).toBeTruthy();
  expect(tick("home")).toBeTruthy();
  expect(screen.getByTestId("setting-up-next")).toBeTruthy();
});

it("work that finishes at once still builds up: ticks at their moments, the button after REVEAL_AT.ready", async () => {
  await render(wrap(<SettingUp />));
  await flush();
  expect(mockApi.saveMe).toHaveBeenCalled(); // the work did not wait
  expect(tick("places")).toBeNull();
  await advance(REVEAL_AT.places);
  expect(tick("places")).toBeTruthy();
  expect(tick("categories")).toBeNull();
  await advance(REVEAL_AT.home - REVEAL_AT.places);
  expect(tick("home")).toBeTruthy();
  expect(screen.queryByTestId("setting-up-next")).toBeNull();
  await advance(REVEAL_AT.ready - REVEAL_AT.home);
  expect(screen.getByTestId("setting-up-next")).toBeTruthy();
  expect(screen.getByText(EN.settingUpNoSignal)).toBeTruthy();
});

it("a stop keeps every pick, says so calmly, and Try again does only what did not finish", async () => {
  mockApi.categories.mockRejectedValueOnce(offline());
  await render(wrap(<SettingUp />));
  await advance(3000);
  expect(screen.getByText(EN.couldNotSave)).toBeTruthy();
  expect(tick("places")).toBeTruthy();
  expect(tick("categories")).toBeNull();
  expect(screen.getByTestId("setting-up-categories").props.accessibilityLabel).toContain(EN.settingUpRowState.stopped);
  expect(mockApi.saveMe).not.toHaveBeenCalled();
  expect(screen.queryByTestId("setting-up-next")).toBeNull();
  expect(seen?.picked.map((c) => c.name)).toEqual(["OPay", "Access", "Cash"]);
  expect(screen.getByTestId("setup-back")).toBeTruthy(); // nothing in flight: going back to change the picks is fine

  await fireEvent.press(screen.getByTestId("setting-up-retry"));
  await flush();
  expect(mockApi.listAccounts).toHaveBeenCalledTimes(1);
  expect(mockApi.createAccount).toHaveBeenCalledTimes(3);
  expect(mockApi.categories).toHaveBeenCalledTimes(2);
  expect(mockApi.saveMe).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(EN.couldNotSave)).toBeNull();
  expect(screen.getByTestId("setting-up-next")).toBeTruthy();
});

it("a server problem uses the catalogue's words, and the person's picks stay", async () => {
  mockApi.createAccount.mockRejectedValueOnce(new ApiProblem({ status: 500 }));
  await render(wrap(<SettingUp />));
  await advance(3000);
  expect(screen.getByTestId("setup-problem")).toBeTruthy();
  expect(screen.queryByText(EN.couldNotSave)).toBeNull();
  expect(seen?.picked).toHaveLength(3);
  expect(mockApi.saveMe).not.toHaveBeenCalled();
});

it("no double start: tapping Try again twice runs once; back is blocked only while work is in flight", async () => {
  mockApi.listAccounts.mockRejectedValueOnce(offline());
  await render(wrap(<SettingUp />));
  expect(mockPreventRemove).toHaveBeenCalledWith(true);
  await advance(3000);
  expect(mockPreventRemove).toHaveBeenLastCalledWith(false);

  const held = later<{ id: string; name: string }[]>();
  mockApi.listAccounts.mockReturnValueOnce(held.promise);
  const retry = screen.getByTestId("setting-up-retry");
  await fireEvent.press(retry);
  await fireEvent.press(retry);
  expect(mockApi.listAccounts).toHaveBeenCalledTimes(2);
  expect(mockPreventRemove).toHaveBeenLastCalledWith(true);
  expect(screen.queryByTestId("setup-back")).toBeNull();
  await act(async () => held.resolve([]));
  await flush();
  expect(mockApi.listAccounts).toHaveBeenCalledTimes(2);
  expect(mockApi.saveMe).toHaveBeenCalledTimes(1);
});

it("the button opens the first-spend screen, once", async () => {
  await render(wrap(<SettingUp />));
  await advance(3000);
  const next = screen.getByTestId("setting-up-next");
  await fireEvent.press(next);
  await fireEvent.press(next);
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledWith("/onboarding/first");
});

it("with animations off, nothing waits: ticks as steps finish and the button straight after", async () => {
  mockMotion.calm = true;
  await render(wrap(<SettingUp />));
  await flush();
  expect(tick("places")).toBeTruthy();
  expect(tick("categories")).toBeTruthy();
  expect(tick("home")).toBeTruthy();
  expect(screen.getByTestId("setting-up-next")).toBeTruthy();
  expect(screen.queryByTestId("setting-up-spinner")).toBeNull();
});

it("nothing picked: no place calls, and the first row says there is nothing to add", async () => {
  await render(wrap(<SettingUp />, { name: "", income: "WEEKLY", picked: [] }));
  expect(screen.getByText(EN.settingUpTitle(null))).toBeTruthy();
  expect(screen.getByText(EN.settingUpPlaces([]))).toBeTruthy();
  await advance(3000);
  expect(mockApi.listAccounts).not.toHaveBeenCalled();
  expect(screen.getByTestId("setting-up-next")).toBeTruthy();
});

it("speaks Pidgin when that was chosen", async () => {
  await render(wrap(<SettingUp />, { name: "Ada", language: "PCM", income: "DAILY", picked: [opay] }));
  expect(screen.getByText(onboardingText("PCM").settingUpTitle("Ada"))).toBeTruthy();
  await advance(3000);
  expect(screen.getByText(onboardingText("PCM").settingUpReady)).toBeTruthy();
});

describe("the business paths (B3-SettingUp)", () => {
  const business = { name: "De-Foodies", startedOn: "2026-11-01", openingCashKobo: null, sells: "FOOD" as const, paused: false, createdAt: "2026-11-01T08:00:00.000Z" };
  const withBusiness = (ui: ReactElement, setup: Partial<SetupState>) => {
    const tree = wrap(ui, setup);
    client.setQueryData(keys.business, { available: true, business });
    return tree;
  };

  it("My business: the business card and rows, no income question, keeps the stamp the business screen got, then the first sale", async () => {
    mockMotion.calm = true;
    const stamped = { ...ME, useFor: "BUSINESS", onboardedAt: "2026-12-29T00:00:00.000Z" } as unknown as Me;
    await render(withBusiness(<SettingUp />, { name: "Ada Obi", answer: "BUSINESS", income: null, picked: [opay, cash], finished: stamped }));
    await flush();
    expect(screen.getByText(B.settingUpTitle("De-Foodies", "Ada"))).toBeTruthy();
    expect(screen.getByText(B.settingUpCategories)).toBeTruthy();
    expect(screen.getByText(B.settingUpHome)).toBeTruthy();
    expect(screen.getByTestId("setting-up-business", { includeHiddenElements: true })).toBeTruthy();
    expect(tick("home")).toBeTruthy();
    expect(mockApi.createAccount).toHaveBeenCalledTimes(2);
    expect(mockApi.saveMe).not.toHaveBeenCalled(); // no income for a business-only person, and the stamp is already there
    expect(mockBack).not.toHaveBeenCalled();
    expect(screen.getByText(B.settingUpReady)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("setting-up-next"));
    expect(mockPush).toHaveBeenCalledWith("/onboarding/sale");
  });

  it("My business with no stamp yet (came back): stamps setup as the last step", async () => {
    mockMotion.calm = true;
    await render(withBusiness(<SettingUp />, { name: "Ada", answer: "BUSINESS", income: null, picked: [] }));
    await flush();
    expect(mockApi.saveMe).toHaveBeenCalledWith({ onboarded: true });
  });

  it("Both: saves how money comes in last, then the first sale", async () => {
    mockMotion.calm = true;
    await render(withBusiness(<SettingUp />, { name: "Ada", answer: "BOTH", income: "WEEKLY", picked: [opay] }));
    await flush();
    expect(mockApi.saveMe).toHaveBeenLastCalledWith({ incomePattern: "WEEKLY" });
    await fireEvent.press(screen.getByTestId("setting-up-next"));
    expect(mockPush).toHaveBeenCalledWith("/onboarding/sale");
  });
});

