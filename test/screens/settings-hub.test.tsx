// P5-Settings: who you are, your money, the app, and "Sign out" through lib/auth's own useSignOut.
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { settingsCopyEnglish as t } from "@/lib/messages/settings-copy";
import HA from "@/lib/i18n/locales/ha.json";
import { settingsNativeCopyEnglish as n } from "@/lib/messages-native/settings-copy";

import { fakeApi, json, ME, place, PREFS, wrap } from "./settings-harness";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
const mockSignOut = jest.fn(async () => "signed-out");
let mockSignOutBusy = false;
jest.mock("@/lib/auth/use-sign-out", () => ({ useSignOut: () => ({ signOut: mockSignOut, busy: mockSignOutBusy }) }));
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "1.0.0" } } }));

// eslint-disable-next-line import/first
import Settings from "@/app/(app)/settings/index";

let api: ReturnType<typeof fakeApi>;
const ROUTES = {
  "GET /v1/me": () => json(200, ME),
  "GET /v1/notifications/preferences": () => json(200, PREFS),
  "GET /v1/accounts": () => json(200, [place("a1", "OPay", "WALLET"), place("a2", "Cash", "CASH"), { ...place("a3", "Old bank", "BANK"), archivedAt: "2026-11-02T00:00:00Z" }]),
};

beforeEach(() => {
  mockPush.mockClear();
  mockSignOut.mockClear();
  mockSignOutBusy = false;
  delete process.env.EXPO_PUBLIC_WEB_URL;
});
afterEach(() => api?.restore());

describe("Settings", () => {
  it("shows the person, what each setting is set to now, and the version", async () => {
    api = fakeApi(ROUTES);
    await render(wrap(<Settings />));
    expect(await screen.findByText("Ada Okafor")).toBeTruthy();
    expect(screen.getByText("ada.okafor@gmail.com")).toBeTruthy();
    expect(screen.getByText("AO")).toBeTruthy();
    expect(within(screen.getByTestId("settings-language")).getByText(t.languageEN)).toBeTruthy();
    expect(await screen.findByText(t.rowNotificationsHint(3, 5))).toBeTruthy();
    expect(await screen.findByText(t.rowChannelsHint(2))).toBeTruthy(); // the hidden (archived) one is not counted
    expect(screen.getByText(n.aboutVersion("1.0.0"))).toBeTruthy();
    expect(screen.getByText(t.rowPrivacy)).toBeTruthy();
  });

  it("shows Appearance (System · Light · Dark) under The app, System chosen by default", async () => {
    api = fakeApi(ROUTES);
    await render(wrap(<Settings />));
    const row = screen.getByTestId("settings-appearance");
    expect(within(row).getByText(t.appearanceTitle)).toBeTruthy();
    expect(within(row).getByRole("radio", { name: t.themeSystem }).props.accessibilityState.checked).toBe(true);
    expect(within(row).getByRole("radio", { name: t.themeDark })).toBeTruthy();
  });

  it("while the person is loading, a quiet placeholder shows instead of an empty name", async () => {
    api = fakeApi({ ...ROUTES, "GET /v1/me": () => new Promise(() => undefined) });
    await render(wrap(<Settings />));
    expect(screen.getByTestId("settings-profile-loading")).toBeTruthy();
    expect(screen.getByText(t.rowPrivacy)).toBeTruthy(); // the rest of the list is usable
  });

  it("offline, every row still opens; only the 'set to now' lines are missing (no alarm)", async () => {
    api = fakeApi({ "GET /v1/me": () => "offline", "GET /v1/notifications/preferences": () => "offline", "GET /v1/accounts": () => "offline" });
    await render(wrap(<Settings />));
    await waitFor(() => expect(screen.queryByTestId("settings-profile-loading")).toBeNull(), { timeout: 4000 });
    expect(screen.queryByTestId("settings-profile")).toBeNull();
    expect(screen.queryByText(/of 5 on/)).toBeNull();
    await fireEvent.press(screen.getByTestId("settings-reminders"));
    expect(mockPush).toHaveBeenCalledWith("/settings/reminders");
    await fireEvent.press(screen.getByTestId("settings-channels"));
    expect(mockPush).toHaveBeenCalledWith("/settings/channels");
    await fireEvent.press(screen.getByTestId("settings-privacy"));
    expect(mockPush).toHaveBeenCalledWith("/settings/privacy");
  });

  it("Sign out goes through lib/auth's useSignOut, and shows it is busy", async () => {
    api = fakeApi(ROUTES);
    await render(wrap(<Settings />));
    await fireEvent.press(screen.getByTestId("settings-sign-out"));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("Sign out is disabled with 'Signing out…' while it runs", async () => {
    mockSignOutBusy = true;
    api = fakeApi(ROUTES);
    await render(wrap(<Settings />));
    const button = screen.getByTestId("settings-sign-out");
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(within(button).getByText(n.signingOut)).toBeTruthy();
  });

  it("language: the web's five, in the web's order and own names, saved to the account as the API's value, and every screen switches", async () => {
    let language = "EN";
    api = fakeApi({ ...ROUTES, "GET /v1/me": () => json(200, { ...ME, language }), "PATCH /v1/me": (call) => ((language = (call.body as { language: string }).language), json(200, { ...ME, language })) });
    await render(wrap(<Settings />));
    await screen.findByText("Ada Okafor");
    await fireEvent.press(screen.getByTestId("settings-language"));
    const sheet = screen.getByTestId("language-sheet");
    const options = within(sheet).getAllByRole("radio");
    expect(options.map((o) => o.props.testID)).toEqual(["language-EN", "language-PCM", "language-IG", "language-YO", "language-HA"]);
    expect(options.map((o) => o.props.accessibilityLabel)).toEqual(["English", "Pidgin", "Igbo", "Yorùbá", "Hausa"]);
    expect(screen.queryByTestId("language-beta-note")).toBeNull(); // English is live, not beta
    await fireEvent.press(screen.getByTestId("language-YO"));
    await waitFor(() => expect(api.sent("PATCH", "/v1/me")).toEqual([{ method: "PATCH", path: "/v1/me", body: { language: "YO" } }]));
    // the person is read again: the row says Yorùbá, and Settings (no reviewed Yoruba lines yet) stays in English, never keys
    expect(await screen.findByText("Yorùbá")).toBeTruthy();
    expect(screen.getByText(t.languageLabel)).toBeTruthy();
    expect(screen.queryByText(/^settings\./)).toBeNull();
  });

  it("a language set on the web (Hausa) shows on the phone, with the web's beta note in Hausa", async () => {
    api = fakeApi({ ...ROUTES, "GET /v1/me": () => json(200, { ...ME, language: "HA" }) });
    await render(wrap(<Settings />));
    expect(await screen.findByText("Hausa")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("settings-language"));
    expect(screen.getByTestId("language-HA").props.accessibilityState.selected).toBe(true);
    const note = screen.getByTestId("language-beta-note");
    expect(note.props.children).toBe((HA["language.betaNote"] as { v: string }).v);
  });

  it("a language that could not be saved says so in the sheet, calmly", async () => {
    api = fakeApi({ ...ROUTES, "PATCH /v1/me": () => "offline" });
    await render(wrap(<Settings />));
    await screen.findByText("Ada Okafor");
    await fireEvent.press(screen.getByTestId("settings-language"));
    await fireEvent.press(screen.getByTestId("language-PCM"));
    expect(await screen.findByTestId("language-problem")).toBeTruthy();
    expect(screen.getByText(/No connection right now/)).toBeTruthy();
  });

  it("Help opens the website's questions page, only when the website is known", async () => {
    api = fakeApi(ROUTES);
    const view = await render(wrap(<Settings />));
    expect(screen.queryByTestId("settings-help")).toBeNull();
    process.env.EXPO_PUBLIC_WEB_URL = "https://www.pennyplan.test/";
    await view.rerender(wrap(<Settings />));
    expect(screen.getByTestId("settings-help")).toBeTruthy();
    expect(screen.getByText(n.helpHint)).toBeTruthy();
  });

  it("the profile row opens Profile", async () => {
    api = fakeApi(ROUTES);
    await render(wrap(<Settings />));
    await fireEvent.press(await screen.findByTestId("settings-profile"));
    expect(mockPush).toHaveBeenCalledWith("/settings/profile");
  });

  it("Categories sits under 'Where your money lives' and counts the person's own ('From my business' and built-ins are not)", async () => {
    const cat = (id: string, isDefault: boolean) => ({ id, name: id, kind: "EXPENSE", parentId: null, icon: null, isDefault, sortOrder: 1 });
    api = fakeApi({ ...ROUTES, "GET /v1/categories": () => json(200, [cat("cat_food", true), cat("cat_from_my_business", true), cat("c1", false), cat("c2", false)]) });
    await render(wrap(<Settings />));
    const row = await screen.findByTestId("settings-categories");
    expect(await within(row).findByText(n.categoriesOwn(2))).toBeTruthy();
    expect(screen.getByText(t.rowCategories)).toBeTruthy();
    await fireEvent.press(row);
    expect(mockPush).toHaveBeenCalledWith("/settings/categories");
  });

  it("with none of their own, the Categories row keeps the web's line", async () => {
    api = fakeApi({ ...ROUTES, "GET /v1/categories": () => json(200, [{ id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 1 }]) });
    await render(wrap(<Settings />));
    expect(await screen.findByText(t.rowCategoriesHint)).toBeTruthy();
  });

  it("offline, the Categories row has no count line and still opens", async () => {
    api = fakeApi({ ...ROUTES, "GET /v1/categories": () => "offline" });
    await render(wrap(<Settings />));
    await waitFor(() => expect(api.sent("GET", "/v1/categories").length).toBeGreaterThan(0));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.getByTestId("settings-categories").props.accessibilityLabel).toBe(t.rowCategories);
    await fireEvent.press(screen.getByTestId("settings-categories"));
    expect(mockPush).toHaveBeenCalledWith("/settings/categories");
  });

  const link = (data: Record<string, unknown>) => ({ ...ROUTES, "GET /v1/whatsapp/link": () => json(200, { available: true, consent: true, linked: false, phoneMasked: null, pending: null, ...data }) });

  it("WhatsApp is not listed until it is set up on the server (as the web: no row that leads to 'not switched on')", async () => {
    api = fakeApi(link({ available: false, consent: false }));
    await render(wrap(<Settings />));
    await screen.findByText("Ada Okafor");
    await waitFor(() => expect(api.sent("GET", "/v1/whatsapp/link")).toHaveLength(1));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryByTestId("settings-whatsapp")).toBeNull();
  });

  it("WhatsApp, once set up, sits after Reminders and says 'Log by sending a message'", async () => {
    api = fakeApi(link({}));
    await render(wrap(<Settings />));
    expect(await screen.findByText(t.rowWhatsAppHint(false))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("settings-whatsapp"));
    expect(mockPush).toHaveBeenCalledWith("/settings/whatsapp");
  });

  it("WhatsApp with a linked number says so", async () => {
    api = fakeApi(link({ linked: true, phoneMasked: "+234 ••• 5678" }));
    await render(wrap(<Settings />));
    expect(await screen.findByText(t.rowWhatsAppHint(true))).toBeTruthy();
  });
});
