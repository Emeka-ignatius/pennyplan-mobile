// P5-Channels (where your money lives): labels only, never a bank link. One-tap presets, add and change in a sheet that
// keeps what was typed, remove after a plain question.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Alert } from "react-native";

import { __clearAllDrafts } from "@/components/ui/sheet";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { settingsCopyEnglish as t } from "@/lib/messages/settings-copy";

import { fakeApi, json, ME, place, wrap } from "./settings-harness";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));

// eslint-disable-next-line import/first
import Channels from "@/app/(app)/settings/channels";

let api: ReturnType<typeof fakeApi>;

function server(start = [place("a1", "OPay", "WALLET"), place("a2", "GTBank", "BANK", 2_500_000)], extra: Parameters<typeof fakeApi>[0] = {}) {
  let list = [...start];
  let next = 10;
  return fakeApi({
    "GET /v1/me": () => json(200, ME),
    "GET /v1/accounts": () => json(200, list),
    "POST /v1/accounts": (call) => {
      const created = { ...place(`n${next++}`, "", "OTHER"), ...(call.body as object) };
      list = [...list, created];
      return json(201, created);
    },
    "PATCH /v1/accounts/a1": (call) => {
      list = list.map((p) => (p.id === "a1" ? { ...p, ...(call.body as object) } : p));
      return json(200, list[0]);
    },
    "DELETE /v1/accounts/a1": () => {
      list = list.filter((p) => p.id !== "a1");
      return json(200, { ok: true });
    },
    ...extra,
  });
}

beforeEach(() => __clearAllDrafts());
afterEach(() => {
  api?.restore();
  jest.restoreAllMocks();
});

describe("Where your money lives", () => {
  it("while reading: quiet placeholder rows", async () => {
    api = fakeApi({ "GET /v1/accounts": () => new Promise(() => undefined) });
    await render(wrap(<Channels />));
    expect(screen.getByTestId("settings-loading")).toBeTruthy();
    expect(screen.getByText(t.channelsIntro)).toBeTruthy(); // the promise "never reads your balance" shows at once
  });

  it("offline: calm words and 'Try again'", async () => {
    api = fakeApi({ "GET /v1/accounts": () => "offline", "GET /v1/me": () => json(200, ME) });
    await render(wrap(<Channels />));
    expect(await screen.findByText("No connection right now", {}, { timeout: 4000 })).toBeTruthy(); // the read is tried twice (retry: 1)
    expect(screen.getByTestId("settings-retry")).toBeTruthy();
  });

  it("nothing added yet says so, and offers the common ones", async () => {
    api = server([]);
    await render(wrap(<Channels />));
    expect(await screen.findByTestId("places-empty")).toBeTruthy();
    expect(screen.getByTestId("preset-OPay")).toBeTruthy();
  });

  it("lists each place with its kind and starting amount in naira; presets already added are not offered", async () => {
    api = server();
    await render(wrap(<Channels />));
    expect(await screen.findByText("OPay")).toBeTruthy();
    expect(screen.getByText(`${t.channelKinds.BANK} · ₦25,000`)).toBeTruthy();
    expect(screen.queryByTestId("preset-OPay")).toBeNull();
    expect(screen.queryByTestId("preset-GTBank")).toBeNull();
    expect(screen.getByTestId("preset-PalmPay")).toBeTruthy();
  });

  it("one tap adds a common one, with its kind", async () => {
    api = server();
    await render(wrap(<Channels />));
    await fireEvent.press(await screen.findByTestId("preset-PalmPay"));
    await waitFor(() => expect(api.sent("POST", "/v1/accounts")[0]?.body).toEqual({ name: "PalmPay", type: "WALLET" }));
    expect(await screen.findByText(t.channelAdded("PalmPay"))).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("preset-PalmPay")).toBeNull());
  });

  it("adding your own: a name is needed, a taken name is caught, and the starting amount is sent in kobo", async () => {
    api = server();
    await render(wrap(<Channels />));
    await screen.findByText("OPay");
    await fireEvent.press(screen.getByTestId("place-add"));
    await fireEvent.press(screen.getByTestId("place-save"));
    expect(within(screen.getByTestId("place-problem")).getByText(t.channelNameNeeded)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("place-name"), " opay ");
    await fireEvent.press(screen.getByTestId("place-save"));
    expect(within(screen.getByTestId("place-problem")).getByText(t.channelNameTaken)).toBeTruthy();
    expect(api.sent("POST", "/v1/accounts")).toHaveLength(0);

    await fireEvent.changeText(screen.getByTestId("place-name"), "Ajo with Mama Bisi");
    await fireEvent.press(screen.getByTestId("place-kind-AJO"));
    await fireEvent.changeText(screen.getByTestId("place-opening"), "5,000");
    await fireEvent.press(screen.getByTestId("place-save"));
    await waitFor(() => expect(api.sent("POST", "/v1/accounts")[0]?.body).toEqual({ name: "Ajo with Mama Bisi", type: "AJO", openingBalanceKobo: 500_000 }));
    expect(await screen.findByText("Ajo with Mama Bisi")).toBeTruthy();
  });

  it("a save that does not go through keeps everything typed in the boxes", async () => {
    api = server(undefined, { "POST /v1/accounts": () => "offline" });
    await render(wrap(<Channels />));
    await screen.findByText("OPay");
    await fireEvent.press(screen.getByTestId("place-add"));
    await fireEvent.changeText(screen.getByTestId("place-name"), "Kuda savings");
    await fireEvent.press(screen.getByTestId("place-save"));
    expect(within(await screen.findByTestId("place-problem")).getByText(/No connection right now/)).toBeTruthy();
    expect(screen.getByTestId("place-name").props.value).toBe("Kuda savings");
  });

  it("closing the sheet keeps the draft for next time", async () => {
    api = server();
    await render(wrap(<Channels />));
    await screen.findByText("OPay");
    await fireEvent.press(screen.getByTestId("place-add"));
    await fireEvent.changeText(screen.getByTestId("place-name"), "Kuda");
    await fireEvent.press(screen.getByTestId("sheet-close"));
    await fireEvent.press(screen.getByTestId("place-add"));
    expect((await screen.findByTestId("place-name")).props.value).toBe("Kuda");
  });

  it("tap a place to change it; Save shows it is busy", async () => {
    api = server();
    await render(wrap(<Channels />));
    await fireEvent.press(await screen.findByTestId("place-a1"));
    expect(screen.getByTestId("place-name").props.value).toBe("OPay");
    await fireEvent.changeText(screen.getByTestId("place-name"), "OPay main");
    await fireEvent.press(screen.getByTestId("place-save"));
    await waitFor(() => expect(api.sent("PATCH", "/v1/accounts/a1")[0]?.body).toEqual({ name: "OPay main", type: "WALLET", openingBalanceKobo: null }));
    expect(await screen.findByText("OPay main")).toBeTruthy();
    expect(screen.getByText(t.settingSaved)).toBeTruthy();
    expect(homeCopyEnglish.saving).toBe("Saving…");
  });

  it("removing asks first (after closing the sheet), and 'Keep it' changes nothing", async () => {
    const alert = jest.spyOn(Alert, "alert");
    api = server();
    await render(wrap(<Channels />));
    await fireEvent.press(await screen.findByTestId("place-a1"));
    await fireEvent.press(screen.getByTestId("place-remove"));
    expect(alert).toHaveBeenCalledWith(t.channelRemoveTitle("OPay"), t.channelRemoveBody, expect.any(Array));
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual([t.keepIt, t.remove]);
    expect(api.sent("DELETE", "/v1/accounts/a1")).toHaveLength(0);
    buttons[1].onPress?.();
    await waitFor(() => expect(api.sent("DELETE", "/v1/accounts/a1")).toHaveLength(1));
    expect(await screen.findByText(t.channelRemoved("OPay"))).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("place-a1")).toBeNull());
  });
});
