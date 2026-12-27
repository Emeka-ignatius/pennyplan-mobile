// The root layout's push work: a tapped notice opens its screen only once the gate shows the app and the start
// redirect has run; signed out (or setup, or another person's phone) the tap just opens the app. Registers once claimed.
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (href: string) => mockPush(href) } }));
const mockSync = jest.fn(async (..._args: unknown[]) => "registered");
jest.mock("./push", () => ({ ...jest.requireActual("./push"), syncPush: (...args: unknown[]) => mockSync(...args) }));

/* eslint-disable import/first */
import { act, renderHook } from "@testing-library/react-native";
import * as Notifications from "expo-notifications";

import type { Gate } from "@/lib/auth/gate";

import { usePushWork } from "./use-push-work";
/* eslint-enable import/first */

const N = Notifications as typeof Notifications & {
  __reset: () => void;
  __setLastResponse: (r: unknown) => void;
  __emitResponse: (r: unknown) => void;
  __response: (data: Record<string, unknown>, action?: string, id?: string) => unknown;
  __listenerCounts: () => { token: number; response: number };
};
const DAILY = { deepLink: "pennyplan://add", kind: "DAILY_REMINDER" };

interface Props {
  gate: Gate;
  userId: string | null;
  pathname: string;
}
const flush = () => act(async () => new Promise<void>((r) => setImmediate(r)));

beforeEach(() => {
  N.__reset();
  mockPush.mockClear();
  mockSync.mockClear();
});

describe("usePushWork", () => {
  it("cold start: waits through loading and the '/' redirect, then opens quick add once", async () => {
    N.__setLastResponse(N.__response(DAILY, undefined, "cold"));
    const view = await renderHook((p: Props) => usePushWork({ ...p, lang: "EN" }), { initialProps: { gate: "loading", userId: null, pathname: "/" } });
    await flush();
    expect(mockPush).not.toHaveBeenCalled();
    await view.rerender({ gate: "app", userId: "user-ada", pathname: "/" });
    expect(mockPush).not.toHaveBeenCalled(); // "/" still redirecting
    await view.rerender({ gate: "app", userId: "user-ada", pathname: "/home" });
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/add");
    await view.rerender({ gate: "app", userId: "user-ada", pathname: "/add" });
    expect(mockPush).toHaveBeenCalledTimes(1);
    await view.unmount();
  });

  it("warm: a tap with the app open goes straight there", async () => {
    const view = await renderHook((p: Props) => usePushWork({ ...p, lang: "EN" }), { initialProps: { gate: "app", userId: "user-ada", pathname: "/home" } });
    await act(async () => N.__emitResponse(N.__response({ deepLink: "pennyplan://budgets" }, undefined, "w")));
    expect(mockPush).toHaveBeenCalledWith("/budgets");
    await view.unmount();
  });

  it("signed out: the tap just opens the app, and is not kept for after sign-in", async () => {
    const view = await renderHook((p: Props) => usePushWork({ ...p, lang: "EN" }), { initialProps: { gate: "signed-out", userId: null, pathname: "/sign-in" } });
    await act(async () => N.__emitResponse(N.__response(DAILY, undefined, "s")));
    await view.rerender({ gate: "app", userId: "user-ada", pathname: "/home" });
    expect(mockPush).not.toHaveBeenCalled();
    await view.unmount();
  });

  it("setup or another person's phone: the tap is dropped", async () => {
    for (const gate of ["onboarding", "phone-fallback", "expired"] as const) {
      const view = await renderHook((p: Props) => usePushWork({ ...p, lang: "EN" }), { initialProps: { gate, userId: "user-ada", pathname: "/x" } });
      await act(async () => N.__emitResponse(N.__response(DAILY, undefined, `d-${gate}`)));
      await view.rerender({ gate: "app", userId: "user-ada", pathname: "/home" });
      await view.unmount();
    }
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("registers once the diary is claimed (setup or the app), not before; again when the language changes", async () => {
    const view = await renderHook((p: Props & { lang: "EN" | "PCM" }) => usePushWork(p), { initialProps: { gate: "loading", userId: "user-ada", pathname: "/", lang: "EN" } });
    expect(mockSync).not.toHaveBeenCalled();
    await view.rerender({ gate: "onboarding", userId: "user-ada", pathname: "/onboarding", lang: "EN" });
    expect(mockSync).toHaveBeenCalledWith("user-ada", { lang: "EN" });
    await view.rerender({ gate: "app", userId: "user-ada", pathname: "/home", lang: "EN" });
    expect(mockSync).toHaveBeenCalledTimes(1); // still claimed: no new run
    await view.rerender({ gate: "app", userId: "user-ada", pathname: "/home", lang: "PCM" });
    expect(mockSync).toHaveBeenLastCalledWith("user-ada", { lang: "PCM" });
    await view.unmount();
  });

  it("leaves nothing running when the layout goes", async () => {
    const view = await renderHook((p: Props) => usePushWork({ ...p, lang: "EN" }), { initialProps: { gate: "app", userId: "user-ada", pathname: "/home" } });
    expect(N.__listenerCounts()).toEqual({ token: 1, response: 1 });
    await view.unmount();
    expect(N.__listenerCounts()).toEqual({ token: 0, response: 0 });
  });
});
