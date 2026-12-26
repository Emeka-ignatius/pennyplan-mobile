import type { Middleware } from "openapi-fetch";

import { createApiClient } from "@/lib/api";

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
 * The auth hook point: the headers that prove who is signed in.
 *
 * TODO(M5, sign-in): read the Better Auth session token from expo-secure-store and return
 * `{ Authorization: \`Bearer ${token}\` }`. Until then nobody is signed in, so it adds nothing. The token must never
 * be stored anywhere but expo-secure-store, and never logged.
 */
export async function authHeaders(): Promise<Record<string, string>> {
  return {};
}

/** Adds the app's headers to every request. Exported so tests can check exactly what is sent. */
export const appHeadersMiddleware: Middleware = {
  async onRequest({ request }) {
    request.headers.set(SIGNUP_SOURCE_HEADER, SIGNUP_SOURCE);
    for (const [name, value] of Object.entries(await authHeaders())) request.headers.set(name, value);
    return request;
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
