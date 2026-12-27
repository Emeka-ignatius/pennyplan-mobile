// The sign-in screen's states (spec 13.2): Google cancelled is calm, offline says so, and what was typed is never lost.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { signInCopy } from "@/lib/messages/sign-in-copy";
import { authCopyEnglish } from "@/lib/messages-native/auth-copy";
import { splashCopyEnglish } from "@/lib/messages-native/splash-copy";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
const mockGoogle = jest.fn();
const mockSend = jest.fn();
jest.mock("@/lib/auth/sign-in", () => ({
  ...jest.requireActual("@/lib/auth/sign-in"),
  signInWithGoogle: (...a: unknown[]) => mockGoogle(...a),
  sendEmailLink: (...a: unknown[]) => mockSend(...a),
}));

let mockReduced = false;
jest.mock("@/lib/shell/reduced-motion", () => ({ usePrefersReducedMotion: () => mockReduced }));

// eslint-disable-next-line import/first
import SignIn from "@/app/(auth)/sign-in/index";

const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 0 } };
const wrap = (ui: ReactElement) => (
  <QueryClientProvider client={new QueryClient()}>
    <SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>
  </QueryClientProvider>
);

beforeEach(() => {
  mockReduced = false;
  mockPush.mockClear();
  mockGoogle.mockReset();
  mockSend.mockReset();
});

describe("sign in", () => {
  it("closing Google's sheet shows nothing at all (a choice, not a problem)", async () => {
    mockGoogle.mockResolvedValueOnce({ ok: false, reason: "cancelled" });
    await render(wrap(<SignIn />));
    await fireEvent.press(screen.getByTestId("sign-in-google"));
    await waitFor(() => expect(mockGoogle).toHaveBeenCalled());
    expect(screen.queryByTestId("sign-in-problem")).toBeNull();
    expect(screen.queryByText(signInCopy.googleNotOpened)).toBeNull();
  });

  it("Google with no signal says so, calmly", async () => {
    mockGoogle.mockResolvedValueOnce({ ok: false, reason: "offline" });
    await render(wrap(<SignIn />));
    await fireEvent.press(screen.getByTestId("sign-in-google"));
    expect(await screen.findByText(authCopyEnglish.offlineSignIn)).toBeTruthy();
  });

  it("a link that could not be sent (no signal) says so calmly and keeps the typed email in the box", async () => {
    mockSend.mockResolvedValueOnce({ ok: false, reason: "offline" });
    await render(wrap(<SignIn />));
    await fireEvent.changeText(screen.getByTestId("sign-in-email"), "ada@example.com");
    await fireEvent.press(screen.getByTestId("sign-in-send"));
    expect(await screen.findByText(authCopyEnglish.offlineSignIn)).toBeTruthy();
    expect(screen.getByTestId("sign-in-email").props.value).toBe("ada@example.com");
  });

  it("the server could not send it: says it's on our side (never 'check your connection') and keeps the email", async () => {
    mockSend.mockResolvedValueOnce({ ok: false, reason: "unavailable" });
    await render(wrap(<SignIn />));
    await fireEvent.changeText(screen.getByTestId("sign-in-email"), "ada@example.com");
    await fireEvent.press(screen.getByTestId("sign-in-send"));
    expect(await screen.findByText(authCopyEnglish.linkServerTrouble)).toBeTruthy();
    expect(screen.queryByText(/check your connection/i)).toBeNull();
    expect(screen.getByTestId("sign-in-email").props.value).toBe("ada@example.com");
  });

  it("too many tries says to wait", async () => {
    mockSend.mockResolvedValueOnce({ ok: false, reason: "too-many" });
    await render(wrap(<SignIn />));
    await fireEvent.changeText(screen.getByTestId("sign-in-email"), "ada@example.com");
    await fireEvent.press(screen.getByTestId("sign-in-send"));
    expect(await screen.findByText(signInCopy.linkTooMany)).toBeTruthy();
  });

  it("an address that doesn't look like one asks for it, without spending a link request", async () => {
    await render(wrap(<SignIn />));
    await fireEvent.changeText(screen.getByTestId("sign-in-email"), "ada");
    await fireEvent.press(screen.getByTestId("sign-in-send"));
    expect(await screen.findByText(signInCopy.needEmail)).toBeTruthy();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("a sent link goes to 'Check your email' with the address", async () => {
    mockSend.mockResolvedValueOnce({ ok: true });
    await render(wrap(<SignIn />));
    await fireEvent.changeText(screen.getByTestId("sign-in-email"), " ada@example.com ");
    await fireEvent.press(screen.getByTestId("sign-in-send"));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: "/sign-in/check-email", params: { email: "ada@example.com" } }));
  });

  it("draws every part in the artboard's order: picture, headline, lead, Google, or, email, link button, trust line, terms", async () => {
    await render(wrap(<SignIn />));
    const [a, b] = signInCopy.previewSpends;
    const order = [
      a.label,
      b.label,
      signInCopy.previewSafeAmount,
      signInCopy.headline,
      authCopyEnglish.signInLead,
      signInCopy.google,
      signInCopy.emailLabel,
      signInCopy.sendLink,
      signInCopy.trust,
      signInCopy.agreeLead,
    ];
    const tree = JSON.stringify(screen.toJSON());
    const at = order.map((words) => tree.indexOf(JSON.stringify(words).slice(1, -1)));
    for (const i of at) expect(i).toBeGreaterThan(-1);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    expect(screen.getByTestId("sign-in-trust")).toBeTruthy();
    expect(screen.getByText(signInCopy.or, { includeHiddenElements: true })).toBeTruthy();
  });

  it("keeps every part (and the picture) with reduced motion", async () => {
    mockReduced = true;
    await render(wrap(<SignIn />));
    expect(screen.getByText(signInCopy.previewSafeAmount, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId("sign-in-google")).toBeTruthy();
    expect(screen.getByTestId("sign-in-email")).toBeTruthy();
    expect(screen.getByTestId("sign-in-send")).toBeTruthy();
    expect(screen.getByText(signInCopy.trust)).toBeTruthy();
  });

  it("the picture fills a tall area: faint splash chips join the cards once it is measured", async () => {
    await render(wrap(<SignIn />));
    const opts = { includeHiddenElements: true };
    expect(screen.queryByText(splashCopyEnglish.chips[0].label, opts)).toBeNull(); // compact until measured
    await fireEvent(screen.getByTestId("sign-in-picture", opts), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 312, height: 383 } } });
    expect(screen.getByText(splashCopyEnglish.chips[0].label, opts)).toBeTruthy();
    expect(screen.getByText(splashCopyEnglish.chips[3].label, opts)).toBeTruthy();
    expect(screen.getByText(signInCopy.previewSafeAmount, opts)).toBeTruthy();
  });
});
