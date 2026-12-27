// P5-Reminders: the server-side preferences, as on the web. Taps show at once, the server's answer replaces them, a
// problem puts them back and says so, and channels this screen does not show (push, M9) are never dropped.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { settingsCopyEnglish as t } from "@/lib/messages/settings-copy";
import { chooseTime, closeDialog, lastDialog, resetDialog } from "@/test/date-dialog";

import { fakeApi, json, ME, pref, PREFS, wrap } from "./settings-harness";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));

// eslint-disable-next-line import/first
import Reminders from "@/app/(app)/settings/reminders";

let api: ReturnType<typeof fakeApi>;
const checked = (testID: string) => screen.getByTestId(`${testID}-switch`).props.accessibilityState.checked as boolean;

/** A server that remembers what was changed, like the real one. */
function server(start: Record<string, unknown>[] = PREFS, extra: Record<string, Parameters<typeof fakeApi>[0][string]> = {}) {
  let prefs = start.map((p) => ({ ...p }));
  return fakeApi({
    "GET /v1/me": () => json(200, ME),
    "GET /v1/whatsapp/link": () => json(200, { available: false, consent: false, linked: false, phoneMasked: null }),
    "GET /v1/notifications/preferences": () => json(200, prefs),
    "PATCH /v1/notifications/preferences/DAILY_REMINDER": (call) => patch("DAILY_REMINDER", call.body),
    "PATCH /v1/notifications/preferences/OVERSPENDING_ALERT": (call) => patch("OVERSPENDING_ALERT", call.body),
    "PATCH /v1/notifications/preferences/WEEKLY_DIGEST": (call) => patch("WEEKLY_DIGEST", call.body),
    "PATCH /v1/notifications/preferences/MONTHLY_RECAP": (call) => patch("MONTHLY_RECAP", call.body),
    "PATCH /v1/notifications/preferences/DEBT_DUE": (call) => patch("DEBT_DUE", call.body),
    ...extra,
  });
  function patch(type: string, body: unknown) {
    prefs = prefs.map((p) => (p.type === type ? { ...p, ...(body as object) } : p));
    return json(200, prefs.find((p) => p.type === type));
  }
}

beforeEach(resetDialog);
afterEach(() => api?.restore());

describe("Reminders and alerts", () => {
  it("while reading: quiet placeholder rows", async () => {
    api = fakeApi({ "GET /v1/notifications/preferences": () => new Promise(() => undefined) });
    await render(wrap(<Reminders />));
    expect(screen.getByTestId("settings-loading")).toBeTruthy();
  });

  it("offline: calm words and one 'Try again' that reads again", async () => {
    let online = false;
    api = fakeApi({ "GET /v1/notifications/preferences": () => (online ? json(200, PREFS) : "offline"), "GET /v1/me": () => json(200, ME) });
    await render(wrap(<Reminders />));
    expect(await screen.findByText("No connection right now", {}, { timeout: 4000 })).toBeTruthy(); // the read is tried twice (retry: 1)
    online = true;
    await fireEvent.press(screen.getByTestId("settings-retry"));
    expect(await screen.findByTestId("pref-DAILY_REMINDER")).toBeTruthy();
  });

  it("shows each kind as the server has it, the daily reminder first with its time", async () => {
    api = server();
    await render(wrap(<Reminders />));
    await screen.findByTestId("pref-DAILY_REMINDER");
    expect(checked("pref-DAILY_REMINDER")).toBe(true);
    expect(checked("pref-WEEKLY_DIGEST")).toBe(true);
    expect(checked("pref-DEBT_DUE")).toBe(false);
    expect(within(screen.getByTestId("reminder-time")).getByText("8:00 pm")).toBeTruthy();
    expect(screen.getByText(t.notifTypes.DEBT_DUE.name)).toBeTruthy();
    expect(checked("quiet")).toBe(false);
  });

  it("switching a kind off saves just that, and the switch follows the server", async () => {
    api = server();
    await render(wrap(<Reminders />));
    await screen.findByTestId("pref-WEEKLY_DIGEST");
    await fireEvent.press(screen.getByTestId("pref-WEEKLY_DIGEST-switch"));
    await waitFor(() => expect(api.sent("PATCH", "/v1/notifications/preferences/WEEKLY_DIGEST")).toEqual([{ method: "PATCH", path: "/v1/notifications/preferences/WEEKLY_DIGEST", body: { enabled: false } }]));
    await waitFor(() => expect(checked("pref-WEEKLY_DIGEST")).toBe(false));
  });

  it("a change that does not go through goes back and says why", async () => {
    api = server(PREFS, { "PATCH /v1/notifications/preferences/WEEKLY_DIGEST": () => "offline" });
    await render(wrap(<Reminders />));
    await screen.findByTestId("pref-WEEKLY_DIGEST");
    await fireEvent.press(screen.getByTestId("pref-WEEKLY_DIGEST-switch"));
    expect(await screen.findByTestId("toast")).toBeTruthy();
    expect(within(screen.getByTestId("toast")).getByText(/No connection right now/)).toBeTruthy();
    await waitFor(() => expect(checked("pref-WEEKLY_DIGEST")).toBe(true));
  });

  it("email off for one kind keeps every other channel, push (M9) included", async () => {
    api = server([pref("DAILY_REMINDER", true, { channels: ["PUSH", "EMAIL"] })]);
    await render(wrap(<Reminders />));
    await screen.findByTestId("pref-DAILY_REMINDER-email");
    await fireEvent.press(screen.getByTestId("pref-DAILY_REMINDER-email-switch"));
    await waitFor(() => expect(api.sent("PATCH", "/v1/notifications/preferences/DAILY_REMINDER")[0]?.body).toEqual({ channels: ["PUSH"] }));
  });

  it("with no email on the account, the email switch waits and says why", async () => {
    api = server();
    api.restore();
    api = fakeApi({
      "GET /v1/me": () => json(200, { ...ME, email: null }),
      "GET /v1/whatsapp/link": () => json(200, { available: false, consent: false, linked: false, phoneMasked: null }),
      "GET /v1/notifications/preferences": () => json(200, [pref("DAILY_REMINDER", true)]),
    });
    await render(wrap(<Reminders />));
    expect(await screen.findByText(t.notifEmailNeeded)).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("pref-DAILY_REMINDER-email-switch").props.accessibilityState.disabled).toBe(true));
  });

  it("picking a reminder time in Android's time dialog saves the exact HH:MM, any minute", async () => {
    api = server();
    await render(wrap(<Reminders />));
    await fireEvent.press(await screen.findByTestId("reminder-time"));
    const opened = lastDialog()!;
    expect(opened.mode).toBe("time");
    expect([opened.value.getHours(), opened.value.getMinutes()]).toEqual([20, 0]); // the usual 8pm
    await chooseTime("19:45");
    await waitFor(() => expect(api.sent("PATCH", "/v1/notifications/preferences/DAILY_REMINDER")[0]?.body).toEqual({ reminderTime: "19:45" }));
    await waitFor(() => expect(within(screen.getByTestId("reminder-time")).getByText("7:45 pm")).toBeTruthy());
    expect(within(screen.getByTestId("toast")).getByText(t.remindAtSaved)).toBeTruthy();
  });

  it("a time saved on the web (19:30) shows as it is, and the dialog opens on it", async () => {
    api = server([pref("DAILY_REMINDER", true, { reminderTime: "19:30" })]);
    await render(wrap(<Reminders />));
    expect(within(await screen.findByTestId("reminder-time")).getByText("7:30 pm")).toBeTruthy();
    expect(screen.getByTestId("reminder-time").props.accessibilityValue).toEqual({ text: "7:30 pm" });
    await fireEvent.press(screen.getByTestId("reminder-time"));
    expect([lastDialog()!.value.getHours(), lastDialog()!.value.getMinutes()]).toEqual([19, 30]);
    await closeDialog();
    expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
  });

  it("a reminder time outside 8am to 9pm is not saved, and says why", async () => {
    api = server();
    await render(wrap(<Reminders />));
    await fireEvent.press(await screen.findByTestId("reminder-time"));
    await chooseTime("22:30");
    expect(within(await screen.findByTestId("toast")).getByText(t.remindAtBad)).toBeTruthy();
    expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
    expect(within(screen.getByTestId("reminder-time")).getByText("8:00 pm")).toBeTruthy();
  });

  it("'Use 8pm' shows only for a chosen time, and goes back to the usual time", async () => {
    api = server([pref("DAILY_REMINDER", true, { reminderTime: "19:30" })]);
    await render(wrap(<Reminders />));
    await fireEvent.press(await screen.findByTestId("reminder-time-clear"));
    await waitFor(() => expect(api.sent("PATCH", "/v1/notifications/preferences/DAILY_REMINDER")[0]?.body).toEqual({ reminderTime: null }));
    await waitFor(() => expect(within(screen.getByTestId("reminder-time")).getByText("8:00 pm")).toBeTruthy());
    expect(screen.queryByTestId("reminder-time-clear")).toBeNull();
  });

  it("quiet hours: switching on sets the same window on every kind; off clears it on every kind", async () => {
    api = server();
    await render(wrap(<Reminders />));
    await screen.findByTestId("quiet");
    await fireEvent.press(screen.getByTestId("quiet-switch"));
    await waitFor(() => expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(5));
    expect(api.calls.filter((c) => c.method === "PATCH").every((c) => JSON.stringify(c.body) === JSON.stringify({ quietHours: { start: "22:00", end: "06:00" } }))).toBe(true);
    await waitFor(() => expect(within(screen.getByTestId("quiet-from")).getByText("10:00 pm")).toBeTruthy());
    expect(checked("quiet")).toBe(true);

    await fireEvent.press(screen.getByTestId("quiet-switch"));
    await waitFor(() => expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(10));
    expect(api.calls.filter((c) => c.method === "PATCH").slice(5).every((c) => JSON.stringify(c.body) === JSON.stringify({ quietHours: null }))).toBe(true);
    await waitFor(() => expect(checked("quiet")).toBe(false));
  });

  it("quiet hours never saves the same time twice (from = until)", async () => {
    const q = { start: "22:00", end: "06:00" };
    api = server(PREFS.map((p) => ({ ...p, quietHours: q })));
    await render(wrap(<Reminders />));
    await fireEvent.press(await screen.findByTestId("quiet-from"));
    await chooseTime("06:00");
    expect(within(await screen.findByTestId("toast")).getByText(t.quietBad)).toBeTruthy();
    expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
  });

  it("quiet hours take any minute and save the same window on every kind", async () => {
    const q = { start: "22:00", end: "06:00" };
    api = server(PREFS.map((p) => ({ ...p, quietHours: q })));
    await render(wrap(<Reminders />));
    await fireEvent.press(await screen.findByTestId("quiet-until"));
    await chooseTime("06:45");
    await waitFor(() => expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(5));
    expect(api.calls.filter((c) => c.method === "PATCH").every((c) => JSON.stringify(c.body) === JSON.stringify({ quietHours: { start: "22:00", end: "06:45" } }))).toBe(true);
    await waitFor(() => expect(within(screen.getByTestId("quiet-until")).getByText("6:45 am")).toBeTruthy());
  });
});
