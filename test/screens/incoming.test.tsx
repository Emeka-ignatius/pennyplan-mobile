// The share target and widget taps on screen (M8): the hub route `/incoming`, Home taking kept words, and the
// Settings switch that hides amounts on the widget.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { getSharedPayloads } from "expo-sharing";
import type { ReactElement } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastProvider } from "@/components/ui/toast";
import type { Gate } from "@/lib/auth/gate";
import { GateContext } from "@/lib/auth/gate-context";
import { shareCopyEnglish } from "@/lib/messages-native/share-copy";
import { widgetCopyEnglish } from "@/lib/messages-native/widget-copy";
import { redirectSystemPath, resetIncomingForTests } from "@/lib/share/incoming";
import { useKeptShare } from "@/lib/share/use-kept-share";
import { memoryKv } from "@/lib/widget/kv";
import { HIDE_KEY } from "@/lib/widget/snapshot";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { openTestDiary } from "@/test/diary";

import { fakeApi, ME } from "./home-harness";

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

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { replace: (...a: unknown[]) => mockReplace(...a), push: (...a: unknown[]) => mockPush(...a) } }));
const mockKv = new Map<string, string>();
jest.mock("expo-sqlite/kv-store", () => ({
  Storage: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => void mockKv.set(k, v), removeItemSync: (k: string) => void mockKv.delete(k) },
}));

/* eslint-disable import/first */
import Incoming from "@/app/incoming";
import { WidgetAmountsRow } from "@/components/settings/widget-amounts-row";
/* eslint-enable import/first */

const ALERT = "Acct:012****789 Amt:NGN2,000.00 DR Desc:POS PURCHASE";

function wrap(ui: ReactElement, gate: Gate) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ToastProvider>
          <GateContext.Provider value={gate}>{ui}</GateContext.Provider>
        </ToastProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

function shareText(text = ALERT) {
  (getSharedPayloads as jest.Mock).mockReturnValueOnce([{ value: text, mimeType: "text/plain", shareType: "text" }]);
  return redirectSystemPath({ path: "pennyplan://expo-sharing", initial: true });
}

function KeptShareProbe() {
  useKeptShare();
  return null;
}

const tick = () => new Promise((r) => setTimeout(r, 10));

const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = mockApi.fetch as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const BUSINESS = { name: "Ike's Kitchen", startedOn: "2026-11-01", openingCashKobo: null, paused: false, sells: "FOOD", createdAt: "2026-11-01T08:00:00.000Z" };
/** who is signed in: personal only (no business), both sides, or business only (with the business on, turned off, or no answer yet) */
function person(useFor: "PERSONAL" | "BOTH" | "BUSINESS", business: "on" | "paused" | "none" | "hang" = useFor === "PERSONAL" ? "none" : "on") {
  mockApi.routes["GET /v1/me"] = () => ({ status: 200, body: { ...ME, useFor } });
  mockApi.routes["GET /v1/business"] = () => (business === "hang" ? "hang" : business === "none" ? { status: 404, body: { code: "NOT_FOUND", details: { reason: "NOT_TURNED_ON" } } } : { status: 200, body: { ...BUSINESS, paused: business === "paused" } });
}

beforeEach(async () => {
  mockReplace.mockClear();
  mockPush.mockClear();
  mockKv.clear();
  resetIncomingForTests();
  for (const k of Object.keys(mockApi.routes)) delete mockApi.routes[k];
  person("PERSONAL");
  mockDiary.db = await openTestDiary();
});
afterEach(async () => {
  await mockDiary.db?.close().catch(() => undefined);
});

describe("/incoming", () => {
  it("opens quick add on Paste alert with the shared words once the app is reachable", async () => {
    expect(shareText()).toBe("/incoming");
    const view = await render(wrap(<Incoming />, "loading"));
    await tick();
    expect(mockReplace).not.toHaveBeenCalled(); // still working out who is signed in
    await view.rerender(wrap(<Incoming />, "app"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith({ pathname: "/add", params: { tab: "paste", text: ALERT } });
    expect(mockKv.size).toBe(0); // nothing left on the phone once handed over
  });

  it("signed out: goes where the gate says, keeps the words, says so calmly; Home opens quick add with them later", async () => {
    shareText();
    await render(wrap(<Incoming />, "signed-out"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(mockReplace).toHaveBeenCalledWith("/");
    expect(await screen.findByText(shareCopyEnglish.kept)).toBeTruthy();
    expect(screen.queryByText(ALERT)).toBeNull(); // the words are never shown in a toast
    resetIncomingForTests(); // even if the app restarted during sign-in

    await render(wrap(<KeptShareProbe />, "app"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/add", params: { tab: "paste", text: ALERT } });
    mockPush.mockClear();
    await render(wrap(<KeptShareProbe />, "app")); // Home again: nothing reopens
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("a picture shared: a calm line, then Home", async () => {
    (getSharedPayloads as jest.Mock).mockReturnValueOnce([{ value: "file:///a.jpg", mimeType: "image/jpeg", shareType: "image" }]);
    redirectSystemPath({ path: "pennyplan://expo-sharing", initial: false });
    await render(wrap(<Incoming />, "app"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(mockReplace).toHaveBeenCalledWith("/");
    expect(await screen.findByText(shareCopyEnglish.nothingToKeep)).toBeTruthy();
  });

  it("a widget tap opens quick add on Speak", async () => {
    redirectSystemPath({ path: "pennyplan://add?tab=speak", initial: true });
    await render(wrap(<Incoming />, "app"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(mockReplace).toHaveBeenCalledWith({ pathname: "/add", params: { tab: "speak" } });
  });
});

describe("/incoming, the business widget's links", () => {
  const tap = async (link: string) => {
    redirectSystemPath({ path: link, initial: true });
    await render(wrap(<Incoming />, "app"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(mockReplace).toHaveBeenCalledTimes(1);
    return mockReplace.mock.calls[0][0];
  };

  it("Log a sale opens the business Add sheet on Sale; the mic opens it listening", async () => {
    person("BUSINESS");
    expect(await tap("pennyplan://add?side=business&kind=sale")).toEqual({ pathname: "/business/add", params: { kind: "sale" } });
    mockReplace.mockClear();
    resetIncomingForTests();
    expect(await tap("pennyplan://add?side=business&kind=sale&speak=1")).toEqual({ pathname: "/business/add", params: { kind: "sale", speak: "1" } });
  });

  it("a business-only person never lands on the personal quick add (an old Log a spend widget): the business Add sheet on Sale", async () => {
    person("BUSINESS");
    expect(await tap("pennyplan://add")).toEqual({ pathname: "/business/add", params: { kind: "sale" } });
  });

  it("a business-only person whose business is turned off: the business screens", async () => {
    person("BUSINESS", "paused");
    expect(await tap("pennyplan://add?tab=speak")).toBe("/business");
  });

  it("someone with both: each link opens its own side", async () => {
    person("BOTH");
    expect(await tap("pennyplan://add?side=business&kind=sale")).toEqual({ pathname: "/business/add", params: { kind: "sale" } });
    mockReplace.mockClear();
    resetIncomingForTests();
    expect(await tap("pennyplan://add")).toEqual({ pathname: "/add" });
  });

  it("someone with no business: Log a sale opens the personal quick add", async () => {
    person("PERSONAL");
    expect(await tap("pennyplan://add?side=business&kind=sale&speak=1")).toEqual({ pathname: "/add", params: { tab: "speak" } });
  });

  it("waits for the business's answer rather than guess a side", async () => {
    person("BUSINESS", "hang");
    redirectSystemPath({ path: "pennyplan://add", initial: true });
    await render(wrap(<Incoming />, "app"));
    await tick();
    await tick();
    expect(mockReplace).not.toHaveBeenCalledWith({ pathname: "/add" });
  });
});

describe("Settings › Hide amounts on the widget", () => {
  it("is kept on the phone and redraws the widget", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const kv = memoryKv();
    const refresh = jest.fn(async () => undefined);
    await render(wrap(<WidgetAmountsRow lang="EN" kv={kv} refresh={refresh} />, "app"));
    expect(screen.getByText(widgetCopyEnglish.hideRowTitle)).toBeTruthy();
    const toggle = screen.getByTestId("settings-widget-amounts-switch");
    expect(toggle.props.accessibilityState.checked).toBe(false);
    await fireEvent.press(toggle);
    expect(kv.data.get(HIDE_KEY)).toBe("1");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("settings-widget-amounts-switch").props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByTestId("settings-widget-amounts-switch"));
    expect(kv.data.get(HIDE_KEY)).toBe("0");
    jest.restoreAllMocks();
  });

  it("is not offered where there is no widget (not Android)", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await render(wrap(<WidgetAmountsRow lang="EN" kv={memoryKv()} />, "app"));
    expect(screen.queryByText(widgetCopyEnglish.hideRowTitle)).toBeNull();
    jest.restoreAllMocks();
  });
});
