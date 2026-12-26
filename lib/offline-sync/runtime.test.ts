// Native only: TanStack Query's "online" follows the phone's network, and "back to the front" is seen once per return.
import { onlineManager } from "@tanstack/react-query";
import { AppState } from "react-native";

const listeners: ((s: { isConnected?: boolean | null; isInternetReachable?: boolean | null }) => void)[] = [];
jest.mock("expo-network", () => ({
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  addNetworkStateListener: jest.fn((cb: (typeof listeners)[number]) => {
    listeners.push(cb);
    return { remove: () => listeners.splice(listeners.indexOf(cb), 1) };
  }),
}));
jest.mock("expo-sqlite", () => ({ openDatabaseAsync: jest.fn(), deleteDatabaseAsync: jest.fn(), defaultDatabaseDirectory: "/data/SQLite" }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));

// eslint-disable-next-line import/first
import { subscribeForeground, subscribeNetwork, watchNetwork } from "./runtime";

describe("the phone's network and app state", () => {
  it("TanStack Query goes offline and online with the phone", async () => {
    const stop = watchNetwork();
    await new Promise((r) => setTimeout(r, 0));
    expect(onlineManager.isOnline()).toBe(true);
    listeners.forEach((l) => l({ isConnected: false, isInternetReachable: false }));
    expect(onlineManager.isOnline()).toBe(false);
    listeners.forEach((l) => l({ isConnected: true, isInternetReachable: null })); // unknown reachability counts as online: it is a hint
    expect(onlineManager.isOnline()).toBe(true);
    stop();
  });

  it("connected but without internet counts as offline", async () => {
    const seen: boolean[] = [];
    const stop = subscribeNetwork((o) => seen.push(o));
    await new Promise((r) => setTimeout(r, 0));
    listeners.forEach((l) => l({ isConnected: true, isInternetReachable: false }));
    expect(seen).toEqual([true, false]);
    stop();
    expect(listeners).toHaveLength(0);
  });

  it("fires once when the app returns to the front", () => {
    let handler: (s: string) => void = () => undefined;
    const spy = jest.spyOn(AppState, "addEventListener").mockImplementation(((_: string, cb: (s: string) => void) => {
      handler = cb;
      return { remove: () => undefined };
    }) as never);
    const back = jest.fn();
    const stop = subscribeForeground(back);
    handler("background");
    handler("active");
    handler("active");
    expect(back).toHaveBeenCalledTimes(1);
    stop();
    spy.mockRestore();
  });
});
