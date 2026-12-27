// Settings › Reminders, the phone's own part (M9): "Reminders on this phone" is the only place the app asks Android for
// permission (from a tap). Off / on / blocked (with "Open phone settings"), and each kind's "On this phone" switch for
// the PUSH channel, usable only while the phone's switch is on, with email and WhatsApp left exactly as they were.
const mockProject: { id: string | undefined } = { id: "11111111-2222-3333-4444-555555555555" };
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    get easConfig() {
      return mockProject.id ? { projectId: mockProject.id } : undefined;
    },
    expoConfig: { version: "1.0.0" },
  },
}));
jest.mock("@/lib/auth/phone", () => ({
  ...jest.requireActual("@/lib/auth/phone"),
  getPhone: () => ({ claim: "ok", userId: "user-ada", otherUnsent: 0, sync: "saved", pending: 0 }),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));

/* eslint-disable import/first */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Linking } from "react-native";

import Reminders from "@/app/(app)/settings/reminders";
import { resetSessionForTests, setProfile, startSession } from "@/lib/auth/session";
import { settingsCopyEnglish as t } from "@/lib/messages/settings-copy";
import { pushCopyEnglish as w } from "@/lib/messages-native/push-copy";
import { phonePushRow } from "@/lib/push/use-phone-push";

import { fakeApi, json, ME, pref, wrap as wrapWith } from "./settings-harness";
/* eslint-enable import/first */

const N = Notifications as typeof Notifications & {
  __reset: () => void;
  __calls: string[];
  __setPermission: (p: { status: string; canAskAgain: boolean }) => void;
  __setAnswer: (p: { status: string; canAskAgain: boolean }) => void;
};
const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
let api: ReturnType<typeof fakeApi>;
const checked = (id: string) => screen.getByTestId(`${id}-switch`).props.accessibilityState.checked as boolean;
const disabled = (id: string) => screen.getByTestId(`${id}-switch`).props.accessibilityState.disabled as boolean;

type Answer = Parameters<typeof fakeApi>[0][string];

function server(prefs = [pref("DAILY_REMINDER", true, { channels: ["IN_APP", "EMAIL"] }), pref("WEEKLY_DIGEST", false)], test?: Answer) {
  let list = prefs.map((p) => ({ ...p }));
  return fakeApi({
    "GET /v1/me": () => json(200, ME),
    "GET /v1/whatsapp/link": () => json(200, { available: false, consent: false, linked: false, phoneMasked: null }),
    "GET /v1/notifications/preferences": () => json(200, list),
    "PATCH /v1/notifications/preferences/DAILY_REMINDER": (call) => {
      list = list.map((p) => (p.type === "DAILY_REMINDER" ? { ...p, ...(call.body as object) } : p));
      return json(200, list[0]);
    },
    "PUT /v1/push/devices": () => new Response(null, { status: 204 }),
    "DELETE /v1/push/devices": () => new Response(null, { status: 204 }),
    ...(test ? { "POST /v1/notifications/test": test } : {}),
  });
}

beforeEach(async () => {
  store.clear();
  N.__reset();
  mockProject.id = "11111111-2222-3333-4444-555555555555";
  resetSessionForTests();
  await startSession("tok.sig");
  await setProfile("user-ada", ME.email);
});
afterEach(() => api?.restore());

describe("Reminders on this phone", () => {
  it("never asks on its own: the screen opens with the row off and nothing asked", async () => {
    api = server();
    await render(wrap());
    await screen.findByTestId("phone-push");
    await waitFor(() => expect(screen.getByText(w.rowOff)).toBeTruthy());
    expect(checked("phone-push")).toBe(false);
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(api.sent("PUT", "/v1/push/devices")).toEqual([]);
  });

  it("not asked yet: a tap asks Android (channel first), registers, and says it is on", async () => {
    api = server();
    await render(wrap());
    await waitFor(() => expect(disabled("phone-push")).toBe(false));
    await fireEvent.press(screen.getByTestId("phone-push-switch"));
    await waitFor(() => expect(api.sent("PUT", "/v1/push/devices")).toHaveLength(1));
    expect(N.__calls.indexOf("channel:reminders")).toBeLessThan(N.__calls.indexOf("permission:ask"));
    await waitFor(() => expect(checked("phone-push")).toBe(true));
    expect(screen.getByText(w.rowOn)).toBeTruthy();
    expect(within(screen.getByTestId("toast")).getByText(w.onToast)).toBeTruthy();
  });

  it("allowed already: shows on; switching off tells the API to forget this phone", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    api = server();
    await render(wrap());
    await waitFor(() => expect(checked("phone-push")).toBe(true));
    await fireEvent.press(screen.getByTestId("phone-push-switch"));
    await waitFor(() => expect(checked("phone-push")).toBe(false));
    expect(within(screen.getByTestId("toast")).getByText(w.offToast)).toBeTruthy();
    expect(screen.getByText(w.rowOff)).toBeTruthy();
  });

  it("said no and Android won't ask again: explains, and the button opens the phone's settings (no nagging)", async () => {
    N.__setPermission({ status: "denied", canAskAgain: false });
    const open = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    api = server();
    await render(wrap());
    expect(await screen.findByText(w.rowBlocked)).toBeTruthy();
    expect(disabled("phone-push")).toBe(true);
    await fireEvent.press(screen.getByTestId("phone-push-settings"));
    expect(open).toHaveBeenCalledTimes(1);
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("saying no at the question turns the row into the 'open phone settings' help", async () => {
    N.__setAnswer({ status: "denied", canAskAgain: false });
    api = server();
    await render(wrap());
    await waitFor(() => expect(disabled("phone-push")).toBe(false));
    await fireEvent.press(screen.getByTestId("phone-push-switch"));
    expect(await screen.findByText(w.rowBlocked)).toBeTruthy();
    expect(screen.getByTestId("phone-push-settings")).toBeTruthy();
    expect(api.sent("PUT", "/v1/push/devices")).toEqual([]);
  });

  it("a build without push set up: says so, nothing to switch, no 'On this phone' rows", async () => {
    mockProject.id = undefined;
    api = server();
    await render(wrap());
    expect(await screen.findByText(w.rowNotReady)).toBeTruthy();
    expect(disabled("phone-push")).toBe(true);
    await screen.findByTestId("pref-DAILY_REMINDER-email");
    expect(screen.queryByTestId("pref-DAILY_REMINDER-push")).toBeNull();
  });
});

describe("each kind's 'On this phone' (the PUSH channel)", () => {
  it("waits for the phone's switch, and says so", async () => {
    api = server();
    await render(wrap());
    await screen.findByTestId("pref-DAILY_REMINDER-push");
    expect(disabled("pref-DAILY_REMINDER-push")).toBe(true);
    expect(screen.getByText(w.turnOnFirst)).toBeTruthy();
    expect(screen.getByText(t.pushPerKind)).toBeTruthy();
  });

  it("with the phone on: adds PUSH and keeps every other channel; off removes only PUSH", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    api = server();
    await render(wrap());
    await waitFor(() => expect(disabled("pref-DAILY_REMINDER-push")).toBe(false));
    expect(checked("pref-DAILY_REMINDER-push")).toBe(false);
    await fireEvent.press(screen.getByTestId("pref-DAILY_REMINDER-push-switch"));
    await waitFor(() => expect(api.sent("PATCH", "/v1/notifications/preferences/DAILY_REMINDER")[0]?.body).toEqual({ channels: ["IN_APP", "EMAIL", "PUSH"] }));
    await waitFor(() => expect(checked("pref-DAILY_REMINDER-push")).toBe(true));
    await fireEvent.press(screen.getByTestId("pref-DAILY_REMINDER-push-switch"));
    await waitFor(() => expect(api.sent("PATCH", "/v1/notifications/preferences/DAILY_REMINDER")[1]?.body).toEqual({ channels: ["IN_APP", "EMAIL"] }));
  });

  it("a kind that is off shows no channel rows", async () => {
    api = server();
    await render(wrap());
    await screen.findByTestId("pref-WEEKLY_DIGEST");
    expect(screen.queryByTestId("pref-WEEKLY_DIGEST-push")).toBeNull();
  });
});

describe("Send me a test notification", () => {
  const result = (app: string, email = "sent") => () => json(200, { push: "no_phone", email, phones: 0, app, appDevices: app === "sent" ? 1 : 0 });

  async function pressTest() {
    await fireEvent.press(await screen.findByTestId("push-test"));
  }

  it("is only offered while this phone's switch is on (nothing to test otherwise)", async () => {
    api = server(undefined, result("sent"));
    await render(wrap());
    await waitFor(() => expect(screen.getByText(w.rowOff)).toBeTruthy());
    expect(screen.queryByTestId("push-test")).toBeNull();
  });

  it.each([
    ["sent", w.testSent],
    ["no_phone", w.testNoPhone],
    ["not_set_up", w.testNotSetUp],
    ["gone", w.testGone],
    ["failed", w.testCouldNotSend],
  ])("the API says %s about this phone: one calm line says so", async (app, line) => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    api = server(undefined, result(app));
    await render(wrap());
    await pressTest();
    expect(await screen.findByTestId("push-test-result")).toHaveTextContent(line);
    expect(api.sent("POST", "/v1/notifications/test")).toHaveLength(1);
  });

  it("speaks only of this phone, never of the email's result", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    api = server(undefined, result("sent", "no_email"));
    await render(wrap());
    await pressTest();
    expect(await screen.findByTestId("push-test-result")).toHaveTextContent(w.testSent);
  });

  it("one was sent a moment ago (429): says to wait a minute", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    api = server(undefined, () => json(429, { code: "TOO_MANY_REQUESTS", message: "slow down" }));
    await render(wrap());
    await pressTest();
    expect(await screen.findByTestId("push-test-result")).toHaveTextContent(w.testTooSoon);
  });

  it("offline: a calm needs-the-internet line, no toast", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    api = server(undefined, () => "offline");
    await render(wrap());
    await pressTest();
    expect(await screen.findByTestId("push-test-result")).toHaveTextContent(w.testOffline);
    expect(screen.queryByTestId("toast")).toBeNull();
  });

  it("while sending: says 'Sending…', can't be pressed again, then the line shows", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    let answer: (r: Response) => void = () => undefined;
    api = server(undefined, () => new Promise<Response>((done) => (answer = done)));
    await render(wrap());
    await pressTest();
    await waitFor(() => expect(screen.getByTestId("push-test").props.accessibilityState).toEqual({ disabled: true, busy: true }));
    expect(screen.getByText(w.testSending)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("push-test"));
    expect(api.sent("POST", "/v1/notifications/test")).toHaveLength(1);
    answer(json(200, { push: "no_phone", email: "sent", phones: 0, app: "sent", appDevices: 1 }));
    expect(await screen.findByText(w.testSent)).toBeTruthy();
    expect(screen.getByTestId("push-test").props.accessibilityState).toEqual({ disabled: false, busy: false });
  });

  it("never asks Android for permission, whatever the answer", async () => {
    N.__setPermission({ status: "granted", canAskAgain: true });
    api = server(undefined, result("no_phone"));
    await render(wrap());
    await pressTest();
    await screen.findByTestId("push-test-result");
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(N.__calls).not.toContain("permission:ask");
  });
});

describe("the row's state (pure)", () => {
  const s = (status: "undetermined" | "granted" | "denied", canAskAgain = true, off = false, ready = true) => ({ ready, off, permission: { status, canAskAgain } });
  it("undetermined, granted, denied (can ask / can't), turned off here, not ready", () => {
    expect(phonePushRow(null)).toBe("loading");
    expect(phonePushRow(s("undetermined"))).toBe("off");
    expect(phonePushRow(s("granted"))).toBe("on");
    expect(phonePushRow(s("granted", true, true))).toBe("off");
    expect(phonePushRow(s("denied", true))).toBe("off");
    expect(phonePushRow(s("denied", false))).toBe("blocked");
    expect(phonePushRow(s("granted", true, false, false))).toBe("not-ready");
  });
});

function wrap() {
  return wrapWith(<Reminders />);
}
