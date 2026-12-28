// P5-SessionExpired on a real SQLite diary: the waiting entries are listed (newest two), then "and N more"; the outbox is only read.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { authCopyEnglish as native } from "@/lib/messages-native/auth-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry } from "@/lib/offline-sync/outbox";
import { openTestDiary, peek } from "@/test/diary";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
let mockDb: () => Promise<PennyPlanDb> = () => new Promise(() => undefined);
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: () => mockDb() }));
jest.mock("@/lib/auth/session", () => ({ useSession: () => ({ status: "expired", userId: "u1", email: "ada@example.com" }) }));
jest.mock("@/lib/queries/lookups", () => ({
  useCategoryNames: () => ({ list: [], nameOf: (id: string | null) => (id ? "Transport" : null) }),
  useAccountNames: () => ({ list: [], nameOf: (id: string | null) => (id === "acc-cash" ? "Cash" : id === "acc-opay" ? "OPay" : null) }),
}));

// eslint-disable-next-line import/first
import SessionExpired from "@/app/(system)/session-expired";

const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 0 } };
const wrap = (ui: ReactElement) => (
  <QueryClientProvider client={new QueryClient()}>
    <SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>
  </QueryClientProvider>
);

beforeEach(() => mockPush.mockClear());

describe("session expired", () => {
  it("lists the two newest waiting entries with their place, then says how many more", async () => {
    const db = await openTestDiary();
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000, note: "Bread", accountId: "acc-cash", occurredAt: "2026-12-28T07:00:00.000Z" });
    await createEntry(db, { type: "EXPENSE", amountKobo: 40_000, note: "Keke to market", accountId: "acc-cash", occurredAt: "2026-12-28T08:00:00.000Z" });
    await createEntry(db, { type: "EXPENSE", amountKobo: 450_000, note: "Rice", accountId: "acc-opay", occurredAt: "2026-12-28T09:00:00.000Z" });
    mockDb = async () => db;
    const before = await peek.outboxCount(db);

    await render(wrap(<SessionExpired />));
    const card = await screen.findByTestId("expired-waiting");
    expect(within(card).getByText(native.expiredWaitingTitle(3))).toBeTruthy();
    expect(within(card).getByText("Rice")).toBeTruthy();
    expect(within(card).getByText("Keke to market")).toBeTruthy();
    expect(within(card).queryByText("Bread")).toBeNull();
    expect(within(card).getByText("OPay")).toBeTruthy();
    expect(within(card).getAllByTestId("entry-pending")).toHaveLength(2);
    expect(screen.getByTestId("expired-more")).toHaveTextContent(native.expiredMore(1));
    expect(screen.getByText(native.expiredBody)).toBeTruthy();
    expect(screen.getByText(native.expiredUseEmail("ada@example.com"))).toBeTruthy();
    expect(await peek.outboxCount(db)).toBe(before); // only read, never sent or cleared from here
  });

  it("with nothing waiting, shows no card; Sign in still opens sign-in", async () => {
    const db = await openTestDiary();
    mockDb = async () => db;
    await render(wrap(<SessionExpired />));
    await waitFor(() => expect(screen.getByText(native.expiredBody)).toBeTruthy());
    expect(screen.queryByTestId("expired-waiting")).toBeNull();
    await fireEvent.press(screen.getByTestId("expired-sign-in"));
    expect(mockPush).toHaveBeenCalledWith("/sign-in");
  });

  it("with exactly two waiting, there is no 'and more' line", async () => {
    const db = await openTestDiary();
    await createEntry(db, { type: "EXPENSE", amountKobo: 40_000, note: "Keke to market" });
    await createEntry(db, { type: "INCOME", amountKobo: 2_000_000, note: "Salary" });
    mockDb = async () => db;
    await render(wrap(<SessionExpired />));
    await screen.findByTestId("expired-waiting");
    expect(screen.getByText(native.expiredWaitingTitle(2))).toBeTruthy();
    expect(screen.queryByTestId("expired-more")).toBeNull();
  });
});
