import createClient from "openapi-fetch";

import type { paths } from "./schema";

/**
 * The only way the app talks to the API. Types come from the generated `schema.d.ts`; never hand-write request or
 * response types (see CLAUDE.md here).
 *
 * Unlike the web there is no proxy: the app calls the API directly. Paths in `schema.d.ts` already start with `/v1`,
 * so the base URL is the API's origin only, from `EXPO_PUBLIC_API_URL`.
 */
export function apiBaseUrl(): string {
  const url = process.env.EXPO_PUBLIC_API_URL;
  if (!url) throw new Error("EXPO_PUBLIC_API_URL is not set (see .env.example)");
  return url.replace(/\/+$/, "");
}

export function createApiClient(baseUrl: string = apiBaseUrl()) {
  return createClient<paths>({
    baseUrl,
    // Personal data must never come from a cache: said as a header, never as `cache: "no-store"`. React Native's fetch
    // carries out that option by adding `_=<time>` to every GET address, and the API's strict query checks refuse an
    // unknown key (Insights showed "These numbers need a connection" for every period, Dec 2026).
    headers: { "Cache-Control": "no-store" },
    // Never send or keep cookies. The app signs in ONLY with the Bearer header (lib/auth/CLAUDE.md). expo/fetch defaults to
    // "include", so a cookie left by an earlier sign-in would ride along, and Better Auth then demands an Origin (403).
    credentials: "omit",
    // Look fetch up at call time, not once at start-up, so a test (or a later network layer) can replace it.
    fetch: (request) => globalThis.fetch(request),
  });
}

export type { paths } from "./schema";
