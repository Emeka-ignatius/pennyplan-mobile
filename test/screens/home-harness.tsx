// Shared by the Home and quick-add screen tests: a fake API behind the real generated client, and the providers.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastProvider } from "@/components/ui/toast";

export type Handler = (body: unknown) => { status: number; body?: unknown } | Promise<{ status: number; body?: unknown }> | "offline" | "hang";

/**
 * A stand-in API: `routes["GET /v1/me"] = () => ({ status: 200, body })`. A route answering "offline" throws like a phone
 * with no signal; "hang" never answers (loading states). Unknown routes answer 404. Every call is recorded.
 */
export function fakeApi() {
  const routes: Record<string, Handler> = {};
  const calls: { route: string; body: unknown }[] = [];
  let offline = false;
  const fetch = async (input: Request | string, init?: RequestInit) => {
    const request = typeof input === "string" ? new Request(input, init) : input;
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/v1\/capture\/[^/]+\/confirm$/, "/v1/capture/:id/confirm");
    const route = `${request.method} ${path}`;
    let body: unknown;
    try {
      body = request.method === "GET" ? undefined : await request.clone().json();
    } catch {
      body = undefined;
    }
    calls.push({ route, body });
    if (offline) throw new TypeError("Network request failed");
    const handler = routes[route];
    const answer = handler ? await handler(body) : { status: 404, body: { code: "NOT_FOUND" } };
    if (answer === "offline") throw new TypeError("Network request failed");
    if (answer === "hang") return new Promise<Response>(() => undefined);
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  };
  return {
    routes,
    calls,
    fetch,
    setOffline: (v: boolean) => {
      offline = v;
    },
    called: (route: string) => calls.filter((c) => c.route === route),
  };
}

export const ME = { id: "user-ada", email: "ada@example.com", name: "Ada Obi", language: "EN", onboardedAt: "2026-12-01T00:00:00.000Z" };

export const SAFE = {
  basis: "budget",
  period: "WEEK",
  dailyAllowanceKobo: 320000,
  spentTodayKobo: 0,
  leftTodayKobo: 320000,
  remainingInPeriodKobo: 960000,
  daysLeft: 3,
  periodStart: "2026-12-22T00:00:00.000Z",
  periodEnd: "2026-12-29T00:00:00.000Z",
  message: "You're on track.",
};

export const BUDGETS = [
  { id: "b1", categoryId: null, categoryName: null, period: "WEEK", amountKobo: 1600000, spentKobo: 640000, remainingKobo: 960000, percentUsed: 40, status: "on_track", periodStart: SAFE.periodStart, periodEnd: SAFE.periodEnd, daysLeft: 3 },
];

export const HABITS = {
  streak: { current: 4, longest: 9, loggedToday: false, restDays: [] },
  thisWeek: { days: [], daysLogged: 4, target: 5 },
  starterChallenge: null,
  checkedInToday: false,
  badges: [],
};

export const CATEGORIES = [
  { id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 1 },
  { id: "cat_transport", name: "Transport", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 2 },
  { id: "cat_airtime_data", name: "Airtime & data", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 3 },
  { id: "cat_salary_wages", name: "Salary / wages", kind: "INCOME", parentId: null, icon: null, isDefault: true, sortOrder: 4 },
];

export const ACCOUNTS = [
  { id: "acc-opay", name: "OPay", type: "WALLET", openingBalanceKobo: null, archivedAt: null, createdAt: "2026-12-01T00:00:00.000Z" },
  { id: "acc-cash", name: "Cash", type: "CASH", openingBalanceKobo: null, archivedAt: null, createdAt: "2026-12-01T00:00:00.000Z" },
];

/** The answers a signed-in person's app gets on a good day. */
export function goodDay(api: ReturnType<typeof fakeApi>) {
  api.routes["GET /v1/me"] = () => ({ status: 200, body: ME });
  api.routes["GET /v1/budgets/safe-to-spend"] = () => ({ status: 200, body: SAFE });
  api.routes["GET /v1/budgets"] = () => ({ status: 200, body: BUDGETS });
  api.routes["GET /v1/habits"] = () => ({ status: 200, body: HABITS });
  api.routes["GET /v1/categories"] = () => ({ status: 200, body: CATEGORIES });
  api.routes["GET /v1/accounts"] = () => ({ status: 200, body: ACCOUNTS });
  api.routes["POST /v1/capture/:id/confirm"] = () => ({ status: 200, body: { status: "CONFIRMED", edited: false } });
}

export function capture(draft: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  return {
    id: "cap-1",
    channel: "TEXT",
    status: "DRAFT",
    entryId: null,
    createdAt: new Date().toISOString(),
    draft: {
      amountKobo: 450000,
      type: "EXPENSE",
      category: { id: "cat_food", key: "food", name: "Food", matched: "rice" },
      accountId: null,
      accountHint: null,
      occurredAt: new Date().toISOString(),
      note: "rice",
      counterparty: null,
      confidence: 0.95,
      level: "high",
      reasons: [],
      canSave: true,
      ...draft,
    },
    ...extra,
  };
}

const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 0 } };

const clients: QueryClient[] = [];

export function wrap(ui: ReactElement, client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })) {
  clients.push(client);
  return (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ToastProvider>{ui}</ToastProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

/**
 * Call in afterEach: unmounts every screen (which stops a quick-add read still waiting and the toast's timer), lets work already
 * started settle, then empties every query cache made by `wrap`, so nothing from one test (or file) runs on into the next.
 */
export async function settleScreens(): Promise<void> {
  await cleanup();
  await new Promise((resolve) => setImmediate(resolve));
  for (const client of clients.splice(0)) client.clear();
}
