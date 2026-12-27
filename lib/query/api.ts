import type { Middleware } from "openapi-fetch";

import { createApiClient } from "@/lib/api";
import { getToken, markExpired } from "@/lib/auth/session";

import { ApiProblem } from "./api-problem";

export { ApiProblem };

/**
 * THE one door to the API for server data, mirroring the web's `lib/query/api.ts`. Each endpoint is wrapped once in
 * `lib/queries/<domain>.ts` (one hook or function per endpoint), and components use only those.
 *
 *   component  ->  lib/queries/<domain>.ts  ->  lib/query/api.ts (this file)  ->  EXPO_PUBLIC_API_URL/v1/...  ->  the API
 *
 * Differences from the web: no proxy (the app calls the API directly), the sign-in token is attached here by
 * `authHeaders()`, and every call says it comes from the Android app.
 */

/** Sent on every call so the API can count sign-ups and use that come from the app (spec 3.4). */
export const SIGNUP_SOURCE_HEADER = "x-signup-source";
export const SIGNUP_SOURCE = "android-app";

/**
 * The headers that prove who is signed in: `Authorization: Bearer <token>` while a session exists (M5). The token is
 * read from the session store (`lib/auth/session.ts`), which mirrors `expo-secure-store`, the only place it is kept.
 * Never log it.
 */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * Adds the app's headers to every request, and ends the session when the API refuses the token it was sent with (401).
 * Only a 401 for the CURRENT token counts, so an old call still in flight can never sign out a newer session. The
 * outbox is never touched: `markExpired` only drops the token, and the "Please sign in" screen takes over.
 * Exported so tests can check exactly what is sent.
 */
export const appHeadersMiddleware: Middleware = {
  async onRequest({ request }) {
    request.headers.set(SIGNUP_SOURCE_HEADER, SIGNUP_SOURCE);
    for (const [name, value] of Object.entries(await authHeaders())) request.headers.set(name, value);
    return request;
  },
  async onResponse({ request, response }) {
    if (response.status === 401) {
      const sent = request.headers.get("authorization");
      const token = getToken();
      if (token && sent === `Bearer ${token}`) await markExpired();
    }
    // Return nothing: the response is only read, never changed. openapi-fetch treats a returned value as a replacement
    // and checks `instanceof Response`, which fails on the phone (Expo's fetch has its own Response class), so returning
    // the same response turned every API call into "no connection" on a real device.
    return undefined;
  },
};

export const api = createApiClient();
api.use(appHeadersMiddleware);

interface Result<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/** Turns an openapi-fetch call into the data, or throws an ApiProblem. A lost connection throws an offline one. */
export async function unwrap<T>(request: Promise<Result<T>>): Promise<T> {
  let result: Result<T>;
  try {
    result = await request;
  } catch {
    throw new ApiProblem({ status: 0, offline: true });
  }
  if (result.response.ok) return result.data as T; // 204 has no body: callers of those return void
  const body = (result.error ?? {}) as { code?: string; message?: string; details?: unknown };
  throw new ApiProblem({ status: result.response.status, code: body.code, message: body.message, details: body.details });
}
