// The routing guard, rendered with Expo Router's own test router: the real GuardedStack and "/" hub, with stand-in screens.
import { act, renderRouter, screen } from "expo-router/testing-library";
import { Stack } from "expo-router";
import { GateRedirect } from "@/components/shell/gate-redirect";
import { useSyncExternalStore } from "react";
import { Text } from "react-native";

import { GuardedStack } from "@/components/shell/guarded-stack";
import { GATE_HOME, type Gate } from "@/lib/auth/gate";
import { GateContext as GateBox, useGate } from "@/lib/auth/gate-context";

// The gate, as a tiny outside store the test can change (the app's comes from the session).
let current: Gate = "loading";
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const setGate = (g: Gate) => {
  current = g;
  listeners.forEach((l) => l());
};

function Root() {
  const gate = useSyncExternalStore(subscribe, () => current);
  return (
    <GateBox.Provider value={gate}>
      <GuardedStack gate={gate} />
    </GateBox.Provider>
  );
}

function Hub() {
  const href = GATE_HOME[useGate()];
  return href ? <GateRedirect href={href} /> : <Text>splash</Text>;
}
const page = (name: string) =>
  function Page() {
    return <Text>{name}</Text>;
  };
// Groups with a layout are ONE screen of the root stack (as in the app), which is what the guard protects.
const group = () => <Stack screenOptions={{ headerShown: false }} />;

const routes = {
  _layout: Root,
  index: Hub,
  "(system)/update-required": page("update required"),
  "(system)/session-expired": page("please sign in"),
  "(system)/phone-fallback": page("someone else used this phone"),
  "(auth)/_layout": group,
  "(auth)/sign-in/index": page("sign in"),
  "(auth)/sign-in/confirm": page("almost there"),
  "(auth)/sign-in/finishing": page("finishing"),
  "onboarding/_layout": group,
  "onboarding/index": page("setup"),
  "(app)/_layout": group,
  "(app)/(tabs)/home/index": page("home"),
  "(app)/(tabs)/activity/index": page("activity"),
};

const to = async (g: Gate) => {
  await act(async () => setGate(g));
};

beforeEach(() => {
  current = "loading";
});

describe("routing guard", () => {
  it("splash while loading, then sign-in when signed out", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    expect(screen.getByText("splash")).toBeTruthy();
    await to("signed-out");
    expect(await screen.findByText("sign in")).toBeTruthy();
  });

  it("signing in moves to the tabs; the session ending moves to 'Please sign in'", async () => {
    const r = await renderRouter(routes, { initialUrl: "/" });
    await to("signed-out");
    await screen.findByText("sign in");
    await to("app");
    expect(await screen.findByText("home")).toBeTruthy();
    expect(r.getPathname()).toBe("/home");
    await to("expired");
    expect(await screen.findByText("please sign in")).toBeTruthy();
  });

  it("update required takes over from anywhere", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await to("app");
    await screen.findByText("home");
    await to("update-required");
    expect(await screen.findByText("update required")).toBeTruthy();
  });

  it("a signed-out person can't open the tabs by link", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await to("signed-out");
    await screen.findByText("sign in");
    const { router } = jest.requireActual("expo-router");
    await act(async () => router.push("/activity"));
    expect(screen.queryByText("activity")).toBeNull();
  });

  it("an email link that starts the app is kept while the session is read", async () => {
    await renderRouter(routes, { initialUrl: "/sign-in/confirm?token=abc" });
    expect(await screen.findByText("almost there")).toBeTruthy();
  });

  it("unfinished setup shows onboarding; finishing it moves to the tabs; a phone that can't be claimed shows the fallback", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await to("onboarding");
    expect(await screen.findByText("setup")).toBeTruthy();
    await to("app");
    expect(await screen.findByText("home")).toBeTruthy();
    await to("phone-fallback");
    expect(await screen.findByText("someone else used this phone")).toBeTruthy();
  });

  it("an expired session can go on to sign in", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await to("expired");
    await screen.findByText("please sign in");
    const { router } = jest.requireActual("expo-router");
    await act(async () => router.push("/sign-in"));
    expect(await screen.findByText("sign in")).toBeTruthy();
  });
});
