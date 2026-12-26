// Shared set-up for the Settings screen tests: a fake API (by method and path, through the real generated client and
// lib/query/api.ts), and the providers every screen sits in (query cache, safe area, toast).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastProvider } from "@/components/ui/toast";

export const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 0 } };

export interface Call {
  method: string;
  path: string;
  body: unknown;
}

type Handler = (call: Call) => Response | Promise<Response> | "offline";

export const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Routes "GET /v1/me" style keys to answers; anything not listed is a 404. "offline" throws like a lost connection. */
export function fakeApi(routes: Record<string, Handler>) {
  const calls: Call[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: Request | string, init?: RequestInit) => {
    const request = typeof input === "string" ? new Request(input, init) : input;
    const url = new URL(request.url);
    const text = await request.text();
    const call: Call = { method: request.method, path: url.pathname + url.search, body: text ? JSON.parse(text) : null };
    calls.push(call);
    const handler = routes[`${request.method} ${url.pathname}`] ?? routes[`${request.method} ${url.pathname}${url.search}`];
    if (!handler) return json(404, { code: "NOT_FOUND" });
    const answer = await handler(call);
    if (answer === "offline") throw new TypeError("Network request failed");
    return answer;
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original), sent: (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path) };
}

export function wrap(ui: ReactElement, client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } })) {
  return (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ToastProvider>{ui}</ToastProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

export const ME = { id: "user-ada", email: "ada.okafor@gmail.com", phone: null, name: "Ada Okafor", bankNames: [], toursSeen: [], image: null, role: "USER", language: "EN", incomePattern: "IRREGULAR", useFor: "PERSONAL", onboardedAt: "2026-11-01T00:00:00Z", timezone: "Africa/Lagos", createdAt: "2026-11-01T00:00:00Z" };

export const pref = (type: string, enabled: boolean, extra: Record<string, unknown> = {}) => ({ type, enabled, channels: ["IN_APP", "EMAIL"], quietHours: null, reminderTime: null, isDefault: false, ...extra });

export const PREFS = [pref("DAILY_REMINDER", true), pref("OVERSPENDING_ALERT", true), pref("WEEKLY_DIGEST", true), pref("MONTHLY_RECAP", false), pref("DEBT_DUE", false)];

export const place = (id: string, name: string, type: string, openingBalanceKobo: number | null = null) => ({ id, name, type, openingBalanceKobo, archivedAt: null, createdAt: "2026-11-01T00:00:00Z" });
