// The email link's landing screen in the app: an old link and a cut-off link each say only what is true.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { signInCopy } from "@/lib/messages/sign-in-copy";

let mockParams: { token?: string } = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));
const mockOpen = jest.fn();
jest.mock("@/lib/auth/email-link", () => ({ openEmailLinkOnce: (...a: unknown[]) => mockOpen(...a) }));

// eslint-disable-next-line import/first
import ConfirmLink from "@/app/(auth)/sign-in/confirm";

const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 0 } };
const wrap = (ui: ReactElement) => (
  <QueryClientProvider client={new QueryClient()}>
    <SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>
  </QueryClientProvider>
);

beforeEach(() => mockOpen.mockReset());

describe("email link screen", () => {
  it("an old or used link says it stopped working, and never calls it incomplete", async () => {
    mockParams = { token: "old-token" };
    mockOpen.mockResolvedValueOnce({ ok: false, reason: "expired" });
    await render(wrap(<ConfirmLink />));
    await waitFor(() => expect(screen.getByText(signInCopy.linkExpired)).toBeTruthy());
    expect(screen.queryByText(signInCopy.confirmIncomplete)).toBeNull();
    expect(screen.getByTestId("confirm-new-link")).toBeTruthy();
  });

  it("a link with no token says it is incomplete, without trying to open it", async () => {
    mockParams = {};
    await render(wrap(<ConfirmLink />));
    expect(screen.getByText(signInCopy.confirmIncomplete)).toBeTruthy();
    expect(mockOpen).not.toHaveBeenCalled();
  });
});
