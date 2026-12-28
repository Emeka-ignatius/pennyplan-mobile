// Settings › WhatsApp, as the web: not set up on the server → plain words and no button; agree → link → a code to send (Open
// WhatsApp opens the server's wa.me link) → linked; unlink asks first (DESIGN.md "Dialog": disconnect WhatsApp).
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Alert, Linking } from "react-native";

import { settingsCopyEnglish as t } from "@/lib/messages/settings-copy";
import { settingsNativeCopyEnglish as n } from "@/lib/messages-native/settings-copy";

import { fakeApi, json, ME, wrap } from "./settings-harness";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: () => Promise.reject(new Error("no diary in this test")) }));

// eslint-disable-next-line import/first
import WhatsApp from "@/app/(app)/settings/whatsapp";

const OFF = { available: false, consent: false, linked: false, phoneMasked: null, pending: null };
const READY = { available: true, consent: true, linked: false, phoneMasked: null, pending: null };
const PENDING = { code: "K7M4QX", expiresAt: "2026-12-28T20:15:00", openUrl: "https://wa.me/2348000000000?text=LINK%20K7M4QX" };
const LINKED = { available: true, consent: true, linked: true, phoneMasked: "+234 ••• 5678", pending: null };

let api: ReturnType<typeof fakeApi>;
const base = (link: () => Response | Promise<Response> | "offline", extra: Parameters<typeof fakeApi>[0] = {}) =>
  fakeApi({ "GET /v1/me": () => json(200, ME), "GET /v1/business": () => json(200, { available: false, business: null }), "GET /v1/whatsapp/link": link, ...extra });

afterEach(() => {
  api?.restore();
  jest.restoreAllMocks();
});

describe("WhatsApp", () => {
  it("while reading: quiet placeholder rows, and the intro at once", async () => {
    api = base(() => new Promise(() => undefined));
    await render(wrap(<WhatsApp />));
    expect(screen.getByTestId("settings-loading")).toBeTruthy();
    expect(screen.getByText(t.whatsappIntro)).toBeTruthy();
  });

  it("offline: calm words and 'Try again'", async () => {
    api = base(() => "offline");
    await render(wrap(<WhatsApp />));
    expect(await screen.findByText("No connection right now", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByTestId("settings-retry")).toBeTruthy();
  });

  it("not set up on the server: says so plainly, with no switch and no button", async () => {
    api = base(() => json(200, OFF));
    await render(wrap(<WhatsApp />));
    expect(await screen.findByText(t.whatsappOff)).toBeTruthy();
    expect(screen.queryByTestId("whatsapp-consent")).toBeNull();
    expect(screen.queryByTestId("whatsapp-link")).toBeNull();
  });

  it("not agreed yet: only the switch; turning it on records the consent and offers 'Link my number'", async () => {
    let state = { ...READY, consent: false };
    api = base(() => json(200, state), {
      "PUT /v1/me/consents/WHATSAPP_MESSAGING": (call) => {
        state = { ...state, consent: (call.body as { granted: boolean }).granted };
        return json(200, { purpose: "WHATSAPP_MESSAGING", granted: true, version: "2026-10", at: "2026-12-28T00:00:00Z" });
      },
    });
    await render(wrap(<WhatsApp />));
    expect(await screen.findByText(t.whatsappAgreeTitle)).toBeTruthy();
    expect(screen.queryByTestId("whatsapp-link")).toBeNull();
    await fireEvent(screen.getByTestId("whatsapp-consent-switch"), "valueChange", true);
    await waitFor(() => expect(api.sent("PUT", "/v1/me/consents/WHATSAPP_MESSAGING")[0]?.body).toEqual({ granted: true, version: "2026-10" }));
    expect(await screen.findByTestId("whatsapp-link")).toBeTruthy();
  });

  it("'Link my number' is busy while it asks, then shows the code; Open WhatsApp opens the server's wa.me link", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    let state: Omit<typeof READY, "pending"> & { pending: typeof PENDING | null } = { ...READY };
    let answer: () => void = () => undefined;
    api = base(() => json(200, state), {
      "POST /v1/whatsapp/link": () =>
        new Promise<Response>((r) => {
          answer = () => {
            state = { ...state, pending: PENDING };
            r(json(201, PENDING));
          };
        }),
    });
    await render(wrap(<WhatsApp />));
    await fireEvent.press(await screen.findByTestId("whatsapp-link"));
    expect(screen.getByTestId("whatsapp-link").props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    answer();
    const card = await screen.findByTestId("whatsapp-code");
    expect(within(card).getByText("K7M4QX")).toBeTruthy();
    expect(within(card).getByText(`${t.whatsappWaiting} ${t.whatsappCodeUntil("8:15 pm")}`)).toBeTruthy();
    await fireEvent.press(within(card).getByTestId("whatsapp-open"));
    expect(open).toHaveBeenCalledWith(PENDING.openUrl);
  });

  it("when the waiting code turns into a linked number, it says so once and shows how to use it", async () => {
    let state: Record<string, unknown> = { ...READY, pending: PENDING };
    api = base(() => json(200, state));
    const view = await render(wrap(<WhatsApp />));
    await screen.findByTestId("whatsapp-code");
    state = LINKED;
    await waitFor(() => expect(screen.queryByTestId("whatsapp-linked")).toBeTruthy(), { timeout: 6000 }); // read again every 3 s while waiting
    expect(screen.getByText(t.whatsappLinkedLine("+234 ••• 5678"))).toBeTruthy();
    expect(screen.getByText(t.whatsappLinkedToast)).toBeTruthy();
    expect(screen.getByText(t.whatsappExamples[0].say)).toBeTruthy();
    view.unmount();
  }, 10_000);

  it("unlinking asks first; 'Keep it' changes nothing, Unlink forgets the number", async () => {
    const alert = jest.spyOn(Alert, "alert");
    let state: Record<string, unknown> = LINKED;
    api = base(() => json(200, state), {
      "DELETE /v1/whatsapp/link": () => {
        state = READY;
        return json(200, { ok: true });
      },
    });
    await render(wrap(<WhatsApp />));
    await fireEvent.press(await screen.findByTestId("whatsapp-unlink"));
    expect(alert).toHaveBeenCalledWith(n.whatsappUnlinkTitle, n.whatsappUnlinkBody, expect.any(Array));
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual([t.keepIt, t.whatsappUnlink]);
    expect(api.sent("DELETE", "/v1/whatsapp/link")).toHaveLength(0);
    await act(async () => buttons[1].onPress?.());
    expect(await screen.findByText(t.whatsappUnlinkedToast)).toBeTruthy();
    expect(await screen.findByTestId("whatsapp-link")).toBeTruthy();
  });

  it("a link that does not go through says so calmly and leaves the button to try again", async () => {
    api = base(() => json(200, READY), { "POST /v1/whatsapp/link": () => "offline" });
    await render(wrap(<WhatsApp />));
    await fireEvent.press(await screen.findByTestId("whatsapp-link"));
    expect(await screen.findByText(/No connection right now/)).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("whatsapp-link").props.accessibilityState).toMatchObject({ busy: false, disabled: false }));
  });
});
