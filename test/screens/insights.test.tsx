// The light Insights screen: the API's derived numbers in words and bars, week and month, and its loading, offline,
// nothing-yet and problem states.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { summaryLines } from "@/components/insights/insights-screen";
import { localDayKey } from "@/components/insights/insights-math";
import { homeCopyEnglish as copy } from "@/lib/messages/copy";
import { insightsCopyEnglish as words } from "@/lib/messages-native/insights-copy";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: (...a: unknown[]) => mockNavigate(...a), back: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (fn: () => void) => jest.requireActual("react").useEffect(fn, [fn]),
}));

// eslint-disable-next-line import/first
import Insights from "@/app/(app)/(tabs)/insights/index";

// The week holding today, Monday first, as the API sends it.
const today = new Date();
const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
const day = (i: number) => localDayKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
const todayIndex = (today.getDay() + 6) % 7;

const WEEK = {
  period: "week",
  start: monday.toISOString(),
  end: new Date(monday.getTime() + 7 * 86_400_000).toISOString(),
  totals: { expenseKobo: 1_680_000, incomeKobo: 2_000_000, netKobo: 320_000, entryCount: 9 },
  previous: { start: "", end: "", expenseKobo: 1_200_000, incomeKobo: 0 },
  expenseChangePercent: 40,
  topCategories: [
    { categoryId: "cat_food", name: "Food", spentKobo: 690_000, percentOfSpending: 41 },
    { categoryId: "cat_transport", name: "Transport", spentKobo: 420_000, percentOfSpending: 25 },
  ],
  dailySpend: Array.from({ length: todayIndex + 1 }, (_, i) => ({ date: day(i), expenseKobo: i === todayIndex ? 630_000 : 100_000 })),
  daysLogged: 3,
};
const MONTH = { ...WEEK, period: "month", totals: { ...WEEK.totals, expenseKobo: 7_880_000 }, dailySpend: [{ date: `${localDayKey(today).slice(0, 7)}-01`, expenseKobo: 7_880_000 }] };
const EMPTY = { ...WEEK, totals: { expenseKobo: 0, incomeKobo: 0, netKobo: 0, entryCount: 0 }, topCategories: [], dailySpend: [] };
const DIGEST = { language: "EN", requestedLanguage: "EN", summary: "", pattern: { kind: "x", text: "" }, tip: { kind: "x", text: "One Bolt ride was half your transport this week." }, recap: { headline: "", daysLogged: 3, topCategory: null, streakDays: 1 }, summaryData: WEEK };

type Mode = "ok" | "offline" | "empty" | "hang" | "problem";
let mode: Mode = "ok";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname === "/v1/me") return json({ id: "u1", language: "EN" });
    if (mode === "offline") throw new TypeError("Network request failed");
    if (mode === "hang") return new Promise<Response>(() => undefined);
    if (mode === "problem") return json({ code: "INTERNAL" }, 500);
    if (url.pathname === "/v1/insights/weekly") return json(DIGEST);
    if (url.pathname === "/v1/insights/summary") {
      if (mode === "empty") return json(EMPTY);
      return json(url.searchParams.get("period") === "month" ? MONTH : WEEK);
    }
    return json({}, 404);
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});
beforeEach(() => {
  mode = "ok";
  mockNavigate.mockClear();
});

const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (ui: ReactElement) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
    <SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>
  </QueryClientProvider>
);

describe("Insights", () => {
  it("says what was spent this week in words, then draws the days with today in orange", async () => {
    await render(wrap(<Insights />));
    expect(await screen.findByTestId("insights-spent")).toHaveTextContent("₦16,800");
    expect(screen.getByText(copy.insightsSpentTitle.week)).toBeTruthy();
    expect(screen.getByText("You spent ₦16,800 across 9 entries. Food and Transport made up 66% of it.")).toBeTruthy();
    // a week still running is never called "more" than a whole one: it shows last week's total instead
    expect(screen.getByText("Last week: ₦12,000 in total.")).toBeTruthy();
    expect(screen.getByText(words.byDayThisWeek)).toBeTruthy();
    expect(screen.getByLabelText(`${words.weekdaysShort[todayIndex]}: ₦6,300`)).toBeTruthy();
    if (todayIndex < 6) expect(screen.getByLabelText(words.barNothingYet(words.weekdaysShort[6]))).toBeTruthy();
  });

  it("shows where it went, with everything else, and opens those entries in Activity", async () => {
    await render(wrap(<Insights />));
    expect(await screen.findByText(copy.byCategoryTitle)).toBeTruthy();
    expect(screen.getByText(copy.insightsTop("Food", 41))).toBeTruthy();
    expect(screen.getByText(copy.everythingElse)).toBeTruthy();
    expect(screen.getByText("₦5,700")).toBeTruthy(); // 16,800 - 6,900 - 4,200
    await fireEvent.press(screen.getByTestId("insights-category-cat_food-0"));
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: "/activity", params: { period: "WEEK", type: "EXPENSE", category: "cat_food" } });
  });

  it("shows Penny's tip for the week", async () => {
    await render(wrap(<Insights />));
    expect(await screen.findByTestId("insights-tip")).toHaveTextContent(/One Bolt ride/);
  });

  it("the month shows weeks of the month and no weekly tip", async () => {
    await render(wrap(<Insights />));
    await screen.findByTestId("insights-spent");
    await fireEvent.press(screen.getByTestId("insights-period-month"));
    await waitFor(() => expect(screen.getByTestId("insights-spent")).toHaveTextContent("₦78,800"));
    expect(screen.getByText(copy.insightsSpentTitle.month)).toBeTruthy();
    expect(screen.getByText(words.byWeekOfMonth(words.monthNames[today.getMonth()]))).toBeTruthy();
    expect(screen.getByText(words.weekSpan(1, 7))).toBeTruthy();
    expect(screen.queryByTestId("insights-tip")).toBeNull();
  });

  it("shows skeletons while the numbers load", async () => {
    mode = "hang";
    await render(wrap(<Insights />));
    expect(screen.getByTestId("insights-loading")).toBeTruthy();
  });

  it("with no signal says these numbers need a connection, and that entries are safe", async () => {
    mode = "offline";
    await render(wrap(<Insights />));
    expect(await screen.findByText(copy.insightsOfflineTitle)).toBeTruthy();
    expect(screen.getByText(copy.insightsOfflineBody)).toBeTruthy();
  });

  it("a problem on the way is the same calm card, and Try again asks again", async () => {
    mode = "problem";
    await render(wrap(<Insights />));
    await screen.findByTestId("insights-offline");
    mode = "ok";
    await fireEvent.press(screen.getByTestId("insights-retry"));
    expect(await screen.findByTestId("insights-spent")).toBeTruthy();
  });

  it("nothing logged in the period yet says so, with one next step", async () => {
    mode = "empty";
    await render(wrap(<Insights />));
    expect(await screen.findByText(copy.insightsNoneTitle)).toBeTruthy();
    expect(screen.getByText(copy.insightsNoneBody)).toBeTruthy();
  });
});

describe("the summary sentence", () => {
  it("has no 'before' line when there was nothing before", () => {
    expect(summaryLines(copy, "week", { ...WEEK, previous: { expenseKobo: 0 } })).toHaveLength(1);
  });

  it("falls back to the plain line when no category had spending", () => {
    expect(summaryLines(copy, "month", { ...WEEK, topCategories: [], previous: { expenseKobo: 0 } })).toEqual(["You spent ₦16,800 across 9 entries."]);
  });
});
