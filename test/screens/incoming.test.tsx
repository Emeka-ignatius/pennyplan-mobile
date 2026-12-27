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
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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

beforeEach(() => {
  mockReplace.mockClear();
  mockPush.mockClear();
  mockKv.clear();
  resetIncomingForTests();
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
