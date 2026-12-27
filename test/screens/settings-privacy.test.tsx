// P5-Privacy and P5-DeleteAccount: choices the person can change, a copy of their data saved where they choose, and
// account deletion (Play requires it): the exact phrase, the unsent count, plain words on a problem, typed text kept.
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { DELETE_PHRASE } from "@/lib/queries/account";
import { settingsCopyEnglish as t } from "@/lib/messages/settings-copy";
import { settingsNativeCopyEnglish as n } from "@/lib/messages-native/settings-copy";

import { fakeApi, json, ME, wrap } from "./settings-harness";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
const mockPick = jest.fn();
jest.mock("expo-file-system", () => ({ Directory: { pickDirectoryAsync: (...a: unknown[]) => mockPick(...a) } }));
const mockDeleteAccount = jest.fn();
jest.mock("@/components/settings/delete-account", () => ({ deleteAccount: (...a: unknown[]) => mockDeleteAccount(...a) }));
const mockDb = { name: "test-diary" };
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: async () => mockDb }));
let mockPending = 0;
jest.mock("@/lib/auth/phone", () => ({ usePhone: () => ({ claim: "ok", userId: "user-ada", otherUnsent: 0, sync: "saved", pending: mockPending }) }));

// eslint-disable-next-line import/first
import Privacy from "@/app/(app)/settings/privacy";

let api: ReturnType<typeof fakeApi>;
const CONSENTS = [
  { purpose: "TERMS", granted: true, recorded: true, version: "2026-10", at: "2026-11-03T10:00:00Z" },
  { purpose: "PRIVACY", granted: true, recorded: true, version: "2026-10", at: "2026-11-03T10:00:00Z" },
  { purpose: "AI_PROCESSING", granted: true, recorded: true, version: "2026-10", at: "2026-11-03T10:00:00Z" },
  { purpose: "MARKETING", granted: false, recorded: false, version: null, at: null },
];
const checked = (testID: string) => screen.getByTestId(`${testID}-switch`).props.accessibilityState.checked as boolean;

function server(extra: Parameters<typeof fakeApi>[0] = {}) {
  let consents = CONSENTS.map((c) => ({ ...c }));
  return fakeApi({
    "GET /v1/me": () => json(200, ME),
    "GET /v1/me/consents": () => json(200, consents),
    "PUT /v1/me/consents/MARKETING": (call) => {
      consents = consents.map((c) => (c.purpose === "MARKETING" ? { ...c, ...(call.body as { granted: boolean }), recorded: true } : c));
      return json(200, consents.find((c) => c.purpose === "MARKETING"));
    },
    "GET /v1/me/export?format=csv": () => new Response("date,amount", { status: 200, headers: { "content-type": "text/csv", "content-disposition": 'attachment; filename="pennyplan-entries.csv"' } }),
    ...extra,
  });
}

beforeEach(() => {
  mockPick.mockReset();
  mockDeleteAccount.mockReset();
  mockPending = 0;
});
afterEach(() => api?.restore());

describe("Privacy and your data", () => {
  it("never shows a bare 'Not answered yet': terms and privacy with nothing on record show no line at all", async () => {
    // What a real account gets today: nothing records TERMS or PRIVACY, so both come back unrecorded.
    const unrecorded = (purpose: string) => ({ purpose, granted: false, recorded: false, version: null, at: null });
    api = server({ "GET /v1/me/consents": () => json(200, [unrecorded("TERMS"), unrecorded("PRIVACY"), unrecorded("AI_PROCESSING"), unrecorded("MARKETING"), unrecorded("WHATSAPP_MESSAGING"), unrecorded("ORG_SHARING")]) });
    await render(wrap(<Privacy />));
    await screen.findByTestId("consent-ai");
    expect(screen.queryByText(t.notAgreedYet)).toBeNull();
    expect(screen.queryByTestId("consent-terms")).toBeNull();
    expect(screen.queryByTestId("consent-privacy")).toBeNull();
  });

  it("one on record, one not: only the one on record shows, saying what it is", async () => {
    api = server({ "GET /v1/me/consents": () => json(200, [CONSENTS[0], { purpose: "PRIVACY", granted: false, recorded: false, version: null, at: null }, CONSENTS[2], CONSENTS[3]]) });
    await render(wrap(<Privacy />));
    expect((await screen.findByTestId("consent-terms")).props.children).toMatch(/^You agreed to the terms on/);
    expect(screen.queryByTestId("consent-privacy")).toBeNull();
    expect(screen.queryByText(t.notAgreedYet)).toBeNull();
  });

  it("while reading the choices: placeholder rows; the data and delete rows are already there", async () => {
    api = fakeApi({ "GET /v1/me/consents": () => new Promise(() => undefined) });
    await render(wrap(<Privacy />));
    expect(screen.getByTestId("settings-loading")).toBeTruthy();
    expect(screen.getByTestId("privacy-delete")).toBeTruthy();
    expect(screen.getByTestId("download-entries")).toBeTruthy();
  });

  it("offline: calm words for the choices, and delete is still reachable", async () => {
    api = fakeApi({ "GET /v1/me/consents": () => "offline", "GET /v1/me": () => json(200, ME) });
    await render(wrap(<Privacy />));
    expect(await screen.findByText("No connection right now", {}, { timeout: 4000 })).toBeTruthy(); // the read is tried twice (retry: 1)
    expect(screen.getByTestId("privacy-delete")).toBeTruthy();
  });

  it("shows the choices as recorded, and when the terms were agreed", async () => {
    api = server();
    await render(wrap(<Privacy />));
    await screen.findByTestId("consent-ai");
    expect(checked("consent-ai")).toBe(true);
    expect(checked("consent-marketing")).toBe(false);
    expect(screen.getByTestId("consent-terms").props.children).toMatch(/^You agreed to the terms on 3 November 2026/);
  });

  it("changing a choice records it with the version", async () => {
    api = server();
    await render(wrap(<Privacy />));
    await fireEvent.press(await screen.findByTestId("consent-marketing-switch"));
    await waitFor(() => expect(api.sent("PUT", "/v1/me/consents/MARKETING")[0]?.body).toEqual({ granted: true, version: "2026-10" }));
    await waitFor(() => expect(checked("consent-marketing")).toBe(true));
  });

  it("a choice that does not go through goes back and says why", async () => {
    api = server({ "PUT /v1/me/consents/MARKETING": () => "offline" });
    await render(wrap(<Privacy />));
    await fireEvent.press(await screen.findByTestId("consent-marketing-switch"));
    expect(within(await screen.findByTestId("toast")).getByText(/No connection right now/)).toBeTruthy();
    await waitFor(() => expect(checked("consent-marketing")).toBe(false));
  });

  it("download my entries: fetched with the sign-in, written to the folder the person picks", async () => {
    const write = jest.fn(async () => undefined);
    const createFile = jest.fn(() => ({ write }));
    mockPick.mockResolvedValueOnce({ createFile });
    api = server();
    await render(wrap(<Privacy />));
    await fireEvent.press(screen.getByTestId("download-entries"));
    await waitFor(() => expect(createFile).toHaveBeenCalledWith("pennyplan-entries.csv", "text/csv"));
    expect(write).toHaveBeenCalled();
    expect(await screen.findByText(t.downloadReady)).toBeTruthy();
  });

  it("closing the folder picker is not a problem: no 'ready', no alarm", async () => {
    mockPick.mockRejectedValueOnce(new Error("cancelled"));
    api = server();
    await render(wrap(<Privacy />));
    await fireEvent.press(screen.getByTestId("download-entries"));
    await waitFor(() => expect(mockPick).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId("download-entries").props.accessibilityState.busy).toBe(false));
    expect(screen.queryByText(t.downloadReady)).toBeNull();
    expect(screen.queryByText(/No connection/)).toBeNull();
  });

  it("a download with no signal says so calmly; the picker never opens", async () => {
    api = server({ "GET /v1/me/export?format=csv": () => "offline" });
    await render(wrap(<Privacy />));
    await fireEvent.press(screen.getByTestId("download-entries"));
    expect(within(await screen.findByTestId("toast")).getByText(/No connection right now/)).toBeTruthy();
    expect(mockPick).not.toHaveBeenCalled();
  });
});

describe("Delete your account?", () => {
  async function openDialog() {
    api = server();
    await render(wrap(<Privacy />));
    await fireEvent.press(screen.getByTestId("privacy-delete"));
    return screen.getByTestId("delete-dialog");
  }

  it("says what goes, and that bank and wallet money is never touched", async () => {
    await openDialog();
    expect(screen.getByText(t.deleteDialogTitle)).toBeTruthy();
    expect(screen.getByText(t.deleteDialogBody)).toBeTruthy();
    expect(screen.getByText(n.deleteGoes)).toBeTruthy();
    expect(screen.getByText(n.deleteMoneySafe)).toBeTruthy();
    expect(screen.queryByTestId("delete-unsent")).toBeNull();
  });

  it("names how many changes have not been sent and will be removed too", async () => {
    mockPending = 2;
    await openDialog();
    expect(within(screen.getByTestId("delete-unsent")).getByText(t.deleteWaiting(2))).toBeTruthy();
  });

  it("nothing happens until the exact phrase is typed", async () => {
    await openDialog();
    const confirm = () => screen.getByTestId("delete-confirm");
    expect(confirm().props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(confirm());
    await fireEvent.changeText(screen.getByTestId("delete-phrase"), "delete my account");
    expect(confirm().props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(confirm());
    expect(mockDeleteAccount).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId("delete-phrase"), DELETE_PHRASE);
    expect(confirm().props.accessibilityState.disabled).toBe(false);
  });

  it("with the phrase: deletes through deleteAccount with this phone's diary, busy and locked while it runs", async () => {
    let finish: (v: string) => void = () => undefined;
    mockDeleteAccount.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    await openDialog();
    await fireEvent.changeText(screen.getByTestId("delete-phrase"), DELETE_PHRASE);
    await fireEvent.press(screen.getByTestId("delete-confirm"));
    await waitFor(() => expect(mockDeleteAccount).toHaveBeenCalledTimes(1));
    expect(mockDeleteAccount.mock.calls[0][0]).toMatchObject({ db: mockDb });
    expect(screen.getByTestId("delete-confirm").props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(within(screen.getByTestId("delete-confirm")).getByText(t.deleteBusy)).toBeTruthy();
    expect(screen.getByTestId("delete-keep").props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId("delete-scrim", { includeHiddenElements: true })); // cannot be closed while deleting (the scrim is hidden from screen readers by the modal panel)
    await act(async () => screen.getByTestId("delete-dialog", { includeHiddenElements: true }).props.onRequestClose()); // nor by Android's back button
    expect(screen.getByTestId("delete-dialog")).toBeTruthy();
    finish("deleted");
    expect(await screen.findByText(t.deleteDone)).toBeTruthy();
  });

  it("a problem (no signal) says so in plain words, keeps the typed phrase, and lets them try again", async () => {
    mockDeleteAccount.mockRejectedValueOnce(Object.assign(new Error("offline"), { offline: true }));
    await openDialog();
    await fireEvent.changeText(screen.getByTestId("delete-phrase"), DELETE_PHRASE);
    await fireEvent.press(screen.getByTestId("delete-confirm"));
    expect(within(await screen.findByTestId("delete-problem")).getByText(/No connection right now/)).toBeTruthy();
    expect(screen.getByTestId("delete-phrase").props.value).toBe(DELETE_PHRASE);
    expect(screen.getByTestId("delete-confirm").props.accessibilityState.disabled).toBe(false);
  });

  it("'Keep my account' closes it and forgets the typed phrase", async () => {
    await openDialog();
    await fireEvent.changeText(screen.getByTestId("delete-phrase"), "DELETE");
    await fireEvent.press(screen.getByTestId("delete-keep"));
    expect(screen.queryByTestId("delete-dialog")).toBeNull();
    await fireEvent.press(screen.getByTestId("privacy-delete"));
    expect(screen.getByTestId("delete-phrase").props.value).toBe("");
    expect(mockDeleteAccount).not.toHaveBeenCalled();
  });
});
