import { apiBaseUrl } from "@/lib/api";
import { SIGNUP_SOURCE, SIGNUP_SOURCE_HEADER } from "@/lib/query/api";

import { APP_CALLBACK_URL } from "./config";

/**
 * The sign-in doors. These are Better Auth's own routes under `/v1/auth`: the library mounts them, so they are NOT in
 * the API's OpenAPI contract and cannot go through the generated client. This file is the one exception to "no raw
 * fetch", and it stays small: four calls, each answering in plain outcomes the screens turn into words.
 *
 * The session comes back ONLY in the `set-auth-token` response header (Better Auth's bearer plugin, signed). A JSON
 * body's `token` is the bare, unsigned session id: the API refuses it (`requireSignature: true`), and this file never
 * reads it. See penny-plan-backend/src/modules/auth/CLAUDE.md, "Change (Dec 26, 2026)".
 */

export type AuthProblem = "offline" | "too-many" | "unavailable";
export type TokenOutcome = { ok: true; token: string } | { ok: false; reason: AuthProblem | "expired" };
export type SendOutcome = { ok: true } | { ok: false; reason: AuthProblem };

/** The header that carries the signed session token after a sign-in. */
export const AUTH_TOKEN_HEADER = "set-auth-token";
const MAX_TOKEN_LENGTH = 4096; // the API refuses anything longer without looking

/**
 * The signed session token from a response, exactly as sent, or null. Only the header counts. The API's own shape rule
 * (`<token>.<signature>`, at most 4096 characters) is checked so a broken answer is never stored as a session.
 */
export function readAuthToken(response: Pick<Response, "headers">): string | null {
  const value = response.headers.get(AUTH_TOKEN_HEADER);
  if (!value || value.length > MAX_TOKEN_LENGTH) return null;
  const parts = value.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return value;
}

async function send(path: string, init: { method: "GET" | "POST"; body?: unknown; token?: string }): Promise<Response | null> {
  // Never from a cache, as a header: `cache: "no-store"` makes React Native add `_=<time>` to a GET address (lib/api/index.ts).
  const headers: Record<string, string> = { [SIGNUP_SOURCE_HEADER]: SIGNUP_SOURCE, accept: "application/json", "Cache-Control": "no-store" };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  try {
    return await globalThis.fetch(`${apiBaseUrl()}/v1/auth${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: "omit", // never a cookie: see lib/api/index.ts
    });
  } catch {
    return null; // never reached the server: no signal
  }
}

const problemOf = (response: Response | null): AuthProblem => (response === null ? "offline" : response.status === 429 ? "too-many" : "unavailable");

/** POST /v1/auth/sign-in/magic-link: email a one-time link (10 minutes). The link comes back to the app via App Links. */
export async function requestEmailLink(email: string): Promise<SendOutcome> {
  const response = await send("/sign-in/magic-link", { method: "POST", body: { email, callbackURL: APP_CALLBACK_URL } });
  return response?.ok ? { ok: true } : { ok: false, reason: problemOf(response) };
}

/**
 * GET /v1/auth/magic-link/verify?token=…, with NO callbackURL, so the answer is the session itself (not a redirect).
 * A used or out-of-date link is redirected by Better Auth to an error address instead, which never carries
 * `set-auth-token`: that reads as "expired".
 */
export async function verifyEmailLink(linkToken: string): Promise<TokenOutcome> {
  const response = await send(`/magic-link/verify?token=${encodeURIComponent(linkToken)}`, { method: "GET" });
  if (response === null || response.status === 429 || response.status >= 500) return { ok: false, reason: problemOf(response) };
  const token = response.ok ? readAuthToken(response) : null;
  return token ? { ok: true, token } : { ok: false, reason: "expired" };
}

/** POST /v1/auth/sign-in/social with the Google ID token from the phone's own account sheet (no browser, no deep link). */
export async function signInWithGoogleIdToken(idToken: string): Promise<TokenOutcome> {
  const response = await send("/sign-in/social", { method: "POST", body: { provider: "google", idToken: { token: idToken } } });
  const token = response?.ok ? readAuthToken(response) : null;
  return token ? { ok: true, token } : { ok: false, reason: problemOf(response) };
}

/** POST /v1/auth/sign-out with the token: ends the session on the server. "offline" when it could not be reached. */
export async function endServerSession(token: string): Promise<"ended" | "offline" | "refused"> {
  const response = await send("/sign-out", { method: "POST", body: {}, token });
  if (response === null) return "offline";
  return response.ok || response.status === 401 ? "ended" : "refused";
}
