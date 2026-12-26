// The Budgets screen: normal, empty, loading, offline and problem states from GET /v1/budgets, the add / change / remove sheet
// (straight to the API, as the web does: budgets are not entries), and the "My debts" row read from a real SQLite diary.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { __clearAllDrafts } from "@/components/ui/sheet";
import { ToastProvider } from "@/components/ui/toast";
import { homeCopyEnglish as copy } from "@/lib/messages/copy";
import { debtsCopy as d } from "@/lib/messages/debts-copy";
import { budgetsCopyEnglish as words } from "@/lib/messages-native/budgets-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createDebt, recordRepayment } from "@/lib/offline-sync/debts";
import type { Budget } from "@/lib/queries/budgets";
import { createTestDriver, openTestDiary } from "@/test/diary";

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (fn: () => void) => jest.requireActual("react").useEffect(fn, [fn]),
}));

let mockDb: () => Promise<PennyPlanDb> = () => new Promise(() => undefined);
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: () => mockDb() }));

// eslint-disable-next-line import/first
import Budgets from "@/app/(app)/(tabs)/budgets/index";

const budget = (over: Partial<Budget> = {}): Budget => ({
  id: "b_all",
  categoryId: null,
  categoryName: null,
  period: "WEEK",
  amountKobo: 2_600_000,
  spentKobo: 1_640_000,
  remainingKobo: 960_000,
  percentUsed: 63,
  status: "on_track",
  periodStart: "2026-12-21T00:00:00.000Z",
  periodEnd: "2026-12-28T00:00:00.000Z",
  daysLeft: 3,
  ...over,
});
const ARTBOARD: Budget[] = [
  budget(),
  budget({ id: "b_food", categoryId: "cat_food", categoryName: "Food", amountKobo: 1_000_000, spentKobo: 720_000, remainingKobo: 280_000, percentUsed: 72 }),
  budget({ id: "b_bus", categoryId: "cat_transport", categoryName: "Transport", amountKobo: 500_000, spentKobo: 470_000, remainingKobo: 30_000, percentUsed: 94, status: "near" }),
  budget({ id: "b_air", categoryId: "cat_airtime_data", categoryName: "Airtime & data", amountKobo: 300_000, spentKobo: 380_000, remainingKobo: -80_000, percentUsed: 127, status: "over" }),
];
const CATEGORIES = [
  { id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 1 },
  { id: "cat_transport", name: "Transport", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 2 },
  { id: "cat_transport_bus", name: "Bus", kind: "EXPENSE", parentId: "cat_transport", icon: null, isDefault: true, sortOrder: 3 },
  { id: "cat_salary_wages", name: "Salary", kind: "INCOME", parentId: null, icon: null, isDefault: true, sortOrder: 4 },
];

// ---- the API, by method and path
let mode: "ok" | "offline" | "problem" | "hang" = "ok";
let writeMode: "ok" | "offline" = "ok";
let list: Budget[] = [];
let calls: { method: string; path: string; body?: unknown }[] = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = (async (request: Request) => {
    const path = new URL(request.url).pathname;
    const method = request.method;
    const body = method === "GET" || method === "DELETE" ? undefined : await request.json();
    calls.push({ method, path, body });
    if (path === "/v1/me") return json({ id: "u1", name: "Ada", language: "EN" });
    if (path === "/v1/categories") return json(CATEGORIES);
    if (path.startsWith("/v1/budgets")) {
      if (method === "GET") {
        if (mode === "hang") return new Promise(() => undefined);
        if (mode === "offline") throw new TypeError("Network request failed");
        if (mode === "problem") return json({ code: "INTERNAL", message: "boom" }, 500);
        return json(list);
      }
      if (writeMode === "offline") throw new TypeError("Network request failed");
      if (method === "POST") {
        const made = budget({ id: `b_${calls.length}`, ...(body as Partial<Budget>), spentKobo: 0, remainingKobo: (body as Budget).amountKobo, percentUsed: 0 });
        list = [...list, made];
        return json(made, 201);
      }
      const id = path.split("/").pop();
      if (method === "PATCH") {
        list = list.map((b) => (b.id === id ? { ...b, amountKobo: (body as Budget).amountKobo } : b));
        return json(list.find((b) => b.id === id));
      }
      if (method === "DELETE") {
        list = list.filter((b) => b.id !== id);
        return new Response(null, { status: 204 });
      }
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

let db: PennyPlanDb;
const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
function wrap(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ToastProvider>{ui}</ToastProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

beforeEach(async () => {
  mode = "ok";
  writeMode = "ok";
  list = [...ARTBOARD];
  calls = [];
  mockParams = {};
  mockPush.mockClear();
  __clearAllDrafts();
  db = await openTestDiary(createTestDriver());
  mockDb = () => Promise.resolve(db);
});
afterEach(async () => {
  await db.close();
});

const writes = () => calls.filter((c) => c.method !== "GET");
async function keys(...k: string[]) {
  for (const key of k) await fireEvent.press(screen.getByTestId(`key-${key}`));
}

describe("Budgets: what it shows", () => {
  it("shows safe to spend today from the limit on all spending, then each category with a kind status line", async () => {
    await render(wrap(<Budgets />));
    expect(await screen.findByTestId("budgets-hero")).toBeTruthy();
    // ₦9,600 left over 3 days = ₦3,200 a day
    expect(screen.getByTestId("budgets-hero-amount").props.children).toBe("₦3,200");
    expect(screen.getByText("₦9,600 left · 3 days to go")).toBeTruthy();
    expect(screen.getByText(words.heroSpentLine("₦16,400", "₦26,000"))).toBeTruthy();
    expect(screen.getByText(copy.budgetPlannedLine("₦18,000"))).toBeTruthy();
    expect(within(screen.getByTestId("budget-row-b_food")).getByText("Pacing well")).toBeTruthy();
    expect(within(screen.getByTestId("budget-row-b_bus")).getByText("Nearly used up")).toBeTruthy();
    expect(within(screen.getByTestId("budget-row-b_air")).getByText("Over by ₦800")).toBeTruthy();
    expect(within(screen.getByTestId("budget-row-b_air")).getByText("₦0 left")).toBeTruthy();
    // most used first
    expect(screen.getAllByTestId(/^budget-row-/).map((el) => el.props.testID)).toEqual(["budget-row-b_air", "budget-row-b_bus", "budget-row-b_food"]);
    expect(screen.queryByTestId("budgets-period")).toBeNull();
  });

  it("shows the Week · Month switch only when both have budgets, and switches", async () => {
    list = [...ARTBOARD, budget({ id: "b_month", period: "MONTH", amountKobo: 10_000_000, remainingKobo: 5_000_000, daysLeft: 5 })];
    await render(wrap(<Budgets />));
    await fireEvent.press(await screen.findByTestId("budgets-period-MONTH"));
    expect(screen.getByTestId("budgets-hero-amount").props.children).toBe("₦10,000");
    expect(screen.getByText(copy.budgetNoneThisPeriod("MONTH"))).toBeTruthy();
  });

  it("with no budgets, offers a weekly limit and still shows the way into My debts", async () => {
    list = [];
    await render(wrap(<Budgets />));
    expect(await screen.findByTestId("budgets-empty")).toBeTruthy();
    expect(screen.getByText(copy.budgetsEmptyTitle)).toBeTruthy();
    expect(screen.getByText(copy.budgetSetOverall("WEEK"))).toBeTruthy();
    expect(screen.queryByTestId("budgets-add")).toBeNull();
    expect(await screen.findByText(d.sectionTitle)).toBeTruthy();
    expect(screen.getByText(d.emptyHint)).toBeTruthy();
  });

  it("shows quiet blocks while loading", async () => {
    mode = "hang";
    await render(wrap(<Budgets />));
    expect(screen.getByTestId("budgets-loading")).toBeTruthy();
  });

  it("with no signal says so calmly, keeps My debts working from the phone, and tries again", async () => {
    const tunde = await createDebt(db, { personName: "Tunde", initialKobo: 5_000_000 });
    await recordRepayment(db, tunde.id, { amountKobo: 2_000_000 });
    await createDebt(db, { personName: "Chioma", initialKobo: 1_500_000 });
    mode = "offline";
    await render(wrap(<Budgets />));
    expect(await screen.findByTestId("budgets-offline")).toBeTruthy();
    expect(screen.getByText(copy.insightsOfflineTitle)).toBeTruthy();
    expect(await screen.findByText(words.debtsRowOpen("₦45,000", "2 people"))).toBeTruthy();
    mode = "ok";
    await fireEvent.press(screen.getByTestId("budgets-retry"));
    expect(await screen.findByTestId("budgets-hero")).toBeTruthy();
  });

  it("any other problem says what happened in plain words, never a code", async () => {
    mode = "problem";
    await render(wrap(<Budgets />));
    const card = await screen.findByTestId("budgets-problem");
    expect(within(card).queryByText(/500|INTERNAL|boom/)).toBeNull();
  });

  it("the My debts row opens My Debts", async () => {
    await render(wrap(<Budgets />));
    await fireEvent.press(await screen.findByTestId("budgets-debts-row"));
    expect(mockPush).toHaveBeenCalledWith("/debts");
  });
});

describe("Budgets: adding, changing, removing", () => {
  it("sets a weekly limit for all spending on the keypad and sends it to the API", async () => {
    list = [];
    await render(wrap(<Budgets />));
    await fireEvent.press(await screen.findByTestId("budgets-set-weekly"));
    expect(screen.getByTestId("budget-pick-all").props.accessibilityState.selected).toBe(true);
    await keys("2", "6", "k");
    expect(screen.getByTestId("keypad-amount").props.children).toBe("₦26,000");
    expect(screen.getByText(copy.budgetADay("₦3,714"))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("budget-save"));
    await waitFor(() => expect(writes()).toEqual([{ method: "POST", path: "/v1/budgets", body: { categoryId: null, period: "WEEK", amountKobo: 2_600_000 } }]));
    expect(await screen.findByText(copy.budgetSaved)).toBeTruthy();
    expect(await screen.findByTestId("budgets-hero")).toBeTruthy();
  });

  it("a category budget for the month", async () => {
    await render(wrap(<Budgets />));
    await fireEvent.press(await screen.findByTestId("budgets-add"));
    await fireEvent.press(screen.getByTestId("budget-period-MONTH"));
    await fireEvent.press(await screen.findByTestId("budget-pick-cat_transport"));
    expect(screen.queryByTestId("budget-pick-cat_transport_bus")).toBeNull(); // top-level only
    await keys("5", "k");
    await fireEvent.press(screen.getByTestId("budget-save"));
    await waitFor(() => expect(writes()[0]).toEqual({ method: "POST", path: "/v1/budgets", body: { categoryId: "cat_transport", period: "MONTH", amountKobo: 500_000 } }));
  });

  it("a save with no signal keeps the amount typed and says so", async () => {
    list = [];
    writeMode = "offline";
    await render(wrap(<Budgets />));
    await fireEvent.press(await screen.findByTestId("budgets-set-weekly"));
    await keys("2", "0", "k");
    await fireEvent.press(screen.getByTestId("budget-save"));
    expect(await screen.findByTestId("budget-problem")).toBeTruthy();
    expect(screen.getByTestId("keypad-amount").props.children).toBe("₦20,000");
    // closing keeps the draft too
    await fireEvent.press(screen.getByTestId("sheet-close"));
    await fireEvent.press(screen.getByTestId("budgets-set-weekly"));
    expect(screen.getByTestId("keypad-amount").props.children).toBe("₦20,000");
  });

  it("tapping the navy card changes the limit (PATCH, amount only)", async () => {
    await render(wrap(<Budgets />));
    await fireEvent.press(await screen.findByTestId("budgets-hero"));
    expect(screen.getByText(copy.budgetEditTitle)).toBeTruthy();
    expect(screen.getByTestId("keypad-amount").props.children).toBe("₦26,000");
    await fireEvent.press(screen.getByTestId("key-back"));
    await fireEvent.press(screen.getByTestId("key-0"));
    await fireEvent.press(screen.getByTestId("key-0"));
    await fireEvent.press(screen.getByTestId("budget-save"));
    await waitFor(() => expect(writes()).toEqual([{ method: "PATCH", path: "/v1/budgets/b_all", body: { amountKobo: 26_000_000 } }]));
  });

  it("picking a choice that is already set opens it to change, with what was typed", async () => {
    await render(wrap(<Budgets />));
    await fireEvent.press(await screen.findByTestId("budgets-add"));
    await keys("1", "2", "k");
    await fireEvent.press(await screen.findByTestId("budget-pick-cat_food"));
    expect(await screen.findByText(copy.budgetEditTitle)).toBeTruthy();
    expect(screen.getByTestId("keypad-amount").props.children).toBe("₦12,000");
    await fireEvent.press(screen.getByTestId("budget-save"));
    await waitFor(() => expect(writes()).toEqual([{ method: "PATCH", path: "/v1/budgets/b_food", body: { amountKobo: 1_200_000 } }]));
  });

  it("remove, then Undo puts the same budget back", async () => {
    await render(wrap(<Budgets />));
    await fireEvent.press(await screen.findByTestId("budget-row-b_food"));
    await fireEvent.press(screen.getByTestId("budget-remove"));
    await waitFor(() => expect(writes()).toEqual([{ method: "DELETE", path: "/v1/budgets/b_food", body: undefined }]));
    expect(await screen.findByText(copy.budgetRemoved)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("toast-action"));
    await waitFor(() => expect(writes()[1]).toEqual({ method: "POST", path: "/v1/budgets", body: { categoryId: "cat_food", period: "WEEK", amountKobo: 1_000_000 } }));
  });
});
