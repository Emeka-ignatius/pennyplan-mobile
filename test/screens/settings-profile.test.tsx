// Settings › Profile: the name saves with its own button (busy while it goes), a save that does not go through keeps what was
// typed, and who you are signed in as is shown, not changed here.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { homeCopyEnglish } from "@/lib/messages/copy";
import { settingsCopyEnglish as t } from "@/lib/messages/settings-copy";

import { fakeApi, json, ME, wrap } from "./settings-harness";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));

// eslint-disable-next-line import/first
import Profile from "@/app/(app)/settings/profile";

let api: ReturnType<typeof fakeApi>;
afterEach(() => api?.restore());

describe("Profile", () => {
  it("while reading: quiet placeholder rows", async () => {
    api = fakeApi({ "GET /v1/me": () => new Promise(() => undefined) });
    await render(wrap(<Profile />));
    expect(screen.getByTestId("settings-loading")).toBeTruthy();
  });

  it("offline: calm words and 'Try again', no box to type into", async () => {
    api = fakeApi({ "GET /v1/me": () => "offline" });
    await render(wrap(<Profile />));
    expect(await screen.findByText("No connection right now", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByTestId("settings-retry")).toBeTruthy();
    expect(screen.queryByTestId("profile-name")).toBeNull();
  });

  it("shows the name in the box and the email it is signed in with, read-only", async () => {
    api = fakeApi({ "GET /v1/me": () => json(200, ME) });
    await render(wrap(<Profile />));
    expect((await screen.findByTestId("profile-name")).props.value).toBe("Ada Okafor");
    const signIn = screen.getByTestId("profile-sign-in");
    expect(within(signIn).getByText(t.signedInAs)).toBeTruthy();
    expect(within(signIn).getByText("ada.okafor@gmail.com")).toBeTruthy();
    expect(within(signIn).getByText(t.signInNote)).toBeTruthy();
  });

  it("someone who signed in with a phone sees the phone", async () => {
    api = fakeApi({ "GET /v1/me": () => json(200, { ...ME, email: null, phone: "+2348012345678" }) });
    await render(wrap(<Profile />));
    expect(await screen.findByText("+2348012345678")).toBeTruthy();
  });

  it("Save waits for a change: nothing to save while the name is the same or empty", async () => {
    api = fakeApi({ "GET /v1/me": () => json(200, ME) });
    await render(wrap(<Profile />));
    await screen.findByTestId("profile-name");
    expect(screen.getByTestId("profile-save").props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.changeText(screen.getByTestId("profile-name"), "   ");
    expect(screen.getByTestId("profile-save").props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.changeText(screen.getByTestId("profile-name"), "Ada O.");
    expect(screen.getByTestId("profile-save").props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("saves the trimmed name through PATCH /v1/me, shows 'Saving…' while it goes, then says Saved", async () => {
    let answer: (r: Response) => void = () => undefined;
    api = fakeApi({ "GET /v1/me": () => json(200, ME), "PATCH /v1/me": () => new Promise<Response>((r) => (answer = r)) });
    await render(wrap(<Profile />));
    await fireEvent.changeText(await screen.findByTestId("profile-name"), "  Ada O. ");
    await fireEvent.press(screen.getByTestId("profile-save"));
    const button = screen.getByTestId("profile-save");
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(within(button).getByText(homeCopyEnglish.saving)).toBeTruthy();
    expect(api.sent("PATCH", "/v1/me")[0]?.body).toEqual({ name: "Ada O." });
    answer(json(200, { ...ME, name: "Ada O." }));
    expect(await screen.findByText(t.settingSaved)).toBeTruthy();
    expect(screen.getByTestId("profile-name").props.value).toBe("Ada O.");
    expect(screen.getByTestId("profile-save").props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("a save that does not go through keeps what was typed and says so calmly", async () => {
    api = fakeApi({ "GET /v1/me": () => json(200, ME), "PATCH /v1/me": () => "offline" });
    await render(wrap(<Profile />));
    await fireEvent.changeText(await screen.findByTestId("profile-name"), "Ada O.");
    await fireEvent.press(screen.getByTestId("profile-save"));
    expect(await screen.findByText(/No connection right now/)).toBeTruthy();
    expect(screen.getByTestId("profile-name").props.value).toBe("Ada O.");
    await waitFor(() => expect(screen.getByTestId("profile-save").props.accessibilityState).toMatchObject({ busy: false, disabled: false }));
  });
});
