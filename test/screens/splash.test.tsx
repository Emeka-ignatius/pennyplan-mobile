// The animated splash (P1-Splash) and "/": the intro plays once from the launcher, never delays a link, is skipped by a
// tap, does nothing under reduced motion, and the app moves on only when BOTH the intro is done and the gate is ready.
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { useSyncExternalStore } from "react";
import { Text } from "react-native";
import { Stack } from "expo-router";

import { GuardedStack } from "@/components/shell/guarded-stack";
import { type Gate } from "@/lib/auth/gate";
import { GateContext } from "@/lib/auth/gate-context";
import { authCopyEnglish } from "@/lib/messages-native/auth-copy";
import { __resetIntroForTests, INTRO_MS, noteFirstPath, notifyOpenedByNotification, shouldPlayIntro } from "@/lib/shell/intro";

let mockReduced = false;
jest.mock("@/lib/shell/reduced-motion", () => ({ usePrefersReducedMotion: () => mockReduced }));

// eslint-disable-next-line import/first
import Index from "@/app/index";

let current: Gate = "loading";
const listeners = new Set<() => void>();
const setGate = (g: Gate) => {
  current = g;
  listeners.forEach((l) => l());
};
function Root() {
  const gate = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  return (
    <GateContext.Provider value={gate}>
      <GuardedStack gate={gate} />
    </GateContext.Provider>
  );
}
const page = (name: string) =>
  function Page() {
    return <Text>{name}</Text>;
  };
const routes = {
  _layout: Root,
  index: Index,
  "(auth)/_layout": () => <Stack screenOptions={{ headerShown: false }} />,
  "(auth)/sign-in/index": page("sign in"),
  "(auth)/sign-in/confirm": page("almost there"),
};

const advance = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  __resetIntroForTests();
  mockReduced = false;
  current = "loading";
});
afterEach(() => {
  jest.useRealTimers();
});

describe("when the intro may play (lib/shell/intro.ts)", () => {
  it("plays from the launcher, once per cold start", () => {
    noteFirstPath("/");
    expect(shouldPlayIntro(false)).toBe(true);
    expect(shouldPlayIntro(false)).toBe(true); // the same answer for a re-render
  });

  it("never under reduced motion", () => {
    noteFirstPath("/");
    expect(shouldPlayIntro(true)).toBe(false);
  });

  it("never when a link opened the app (email sign-in link, share or widget through /incoming)", () => {
    noteFirstPath("/sign-in/confirm");
    noteFirstPath("/"); // later paths don't count
    expect(shouldPlayIntro(false)).toBe(false);
    __resetIntroForTests();
    noteFirstPath("/incoming");
    expect(shouldPlayIntro(false)).toBe(false);
  });

  it("never when a notification tap started the app", () => {
    noteFirstPath("/");
    notifyOpenedByNotification();
    expect(shouldPlayIntro(false)).toBe(false);
  });
});

describe("the splash on '/'", () => {
  it("keeps its progress bar and 'Loading' label for screen readers", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    const splash = screen.getByTestId("splash");
    expect(splash.props.accessibilityRole).toBe("progressbar");
    expect(splash.props.accessibilityLabel).toBe(authCopyEnglish.loading);
  });

  it("moves on only when BOTH the intro is done and the gate is ready", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await act(async () => setGate("signed-out"));
    await advance(INTRO_MS - 100);
    expect(screen.queryByText("sign in")).toBeNull();
    await advance(200);
    expect(await screen.findByText("sign in")).toBeTruthy();
  });

  it("waits for a slow gate after the intro ends", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await advance(INTRO_MS + 500);
    expect(screen.queryByText("sign in")).toBeNull();
    await act(async () => setGate("signed-out"));
    await advance(10);
    expect(await screen.findByText("sign in")).toBeTruthy();
  });

  it("a tap skips the intro", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await act(async () => setGate("signed-out"));
    await fireEvent.press(screen.getByTestId("splash"));
    await advance(10);
    expect(await screen.findByText("sign in")).toBeTruthy();
  });

  it("reduced motion: the final frame at once, no extra wait", async () => {
    mockReduced = true;
    await renderRouter(routes, { initialUrl: "/" });
    await act(async () => setGate("signed-out"));
    await advance(10);
    expect(await screen.findByText("sign in")).toBeTruthy();
  });

  it("a notification tap that started the app cuts the intro short", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await act(async () => setGate("signed-out"));
    await act(async () => notifyOpenedByNotification());
    await advance(10);
    expect(await screen.findByText("sign in")).toBeTruthy();
  });

  it("plays only once: coming back to '/' later moves on at once", async () => {
    const r = await renderRouter(routes, { initialUrl: "/" });
    await act(async () => setGate("signed-out"));
    await advance(INTRO_MS + 10);
    await screen.findByText("sign in");
    const { router } = jest.requireActual("expo-router");
    await act(async () => router.replace("/"));
    await advance(10);
    expect(r.getPathname()).toBe("/sign-in");
  });

  it("an email link that started the app is shown at once and never replaced", async () => {
    await renderRouter(routes, { initialUrl: "/sign-in/confirm?token=abc" });
    expect(await screen.findByText("almost there")).toBeTruthy();
    await act(async () => setGate("signed-out"));
    await advance(INTRO_MS + 10);
    expect(screen.getByText("almost there")).toBeTruthy();
  });

  it("a link that arrives while the intro plays is never replaced by the redirect", async () => {
    const r = await renderRouter(routes, { initialUrl: "/" });
    const { router } = jest.requireActual("expo-router");
    await act(async () => router.push("/sign-in/confirm?token=abc"));
    await act(async () => setGate("signed-out"));
    await advance(INTRO_MS + 10);
    expect(r.getPathname()).toBe("/sign-in/confirm");
  });
});
