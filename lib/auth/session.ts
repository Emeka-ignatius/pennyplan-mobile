import { useSyncExternalStore } from "react";

import { deleteStoredSession, readStoredSession, writeStoredSession } from "./token-store";

/**
 * Who is signed in on this phone, held in memory and mirrored to `expo-secure-store` (token-store.ts). Tiny on purpose:
 * a plain store with `useSyncExternalStore`, no state library.
 *
 * Read it SYNCHRONOUSLY with `getUserId()` / `getToken()` (the offline sync asks before every batch, and every API call
 * asks for its header), or in a component with `useSession()`.
 *
 *   loading     the stored record is being read (behind the splash)
 *   signed-out  nobody
 *   signed-in   a token; `userId` is null only until GET /v1/me first answers
 *   expired     the API said the token is no longer good (401): the token is gone, the outbox is kept, "Please sign in"
 */
export type SessionState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; token: string; userId: string | null; email: string | null }
  | { status: "expired"; userId: string | null; email: string | null };

let state: SessionState = { status: "loading" };
const listeners = new Set<() => void>();
// Writes to secure storage run one after another, in the order the state changed.
let writes: Promise<unknown> = Promise.resolve();

function set(next: SessionState): void {
  state = next;
  for (const listener of listeners) listener();
}

function persist(step: () => Promise<void>): Promise<void> {
  const run = writes.then(step, step);
  writes = run.catch(() => undefined);
  return run;
}

export const getSession = (): SessionState => state;

/** The diary owner's id for the session as it is NOW, or null (signed out, expired, or not yet known). */
export const getUserId = (): string | null => (state.status === "signed-in" ? state.userId : null);

/** The token to send as `Authorization: Bearer`, or null. Never log it or put it anywhere else. */
export const getToken = (): string | null => (state.status === "signed-in" ? state.token : null);

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useSession = (): SessionState => useSyncExternalStore(subscribeSession, getSession, getSession);

/** Reads the stored record once at start (the root layout keeps the splash up until this settles). */
export async function loadSession(): Promise<SessionState> {
  const stored = await readStoredSession();
  if (state.status !== "loading") return state; // someone signed in or out meanwhile: they win
  if (!stored) set({ status: "signed-out" });
  else if (stored.token) set({ status: "signed-in", token: stored.token, userId: stored.userId, email: stored.email });
  else set({ status: "expired", userId: stored.userId, email: stored.email });
  return state;
}

/**
 * A sign-in gave us a token (the `set-auth-token` header). Kept at once, before anything else can fail, so a used-up
 * email link is never wasted; who it belongs to follows with `setProfile` once GET /v1/me answers.
 */
export function startSession(token: string): Promise<void> {
  set({ status: "signed-in", token, userId: null, email: null });
  return persist(() => writeStoredSession({ token, userId: null, email: null }));
}

/** GET /v1/me answered for the current token. */
export function setProfile(userId: string, email: string | null): Promise<void> {
  if (state.status !== "signed-in") return Promise.resolve();
  if (state.userId === userId && state.email === email) return Promise.resolve();
  const { token } = state;
  set({ status: "signed-in", token, userId, email });
  return persist(() => writeStoredSession({ token, userId, email }));
}

/**
 * The API refused the token (401). The token is dropped at once (memory first, so the very next sync batch sees nobody),
 * and the person's id and email are kept for the "Please sign in" screen. Never touches the outbox.
 */
export function markExpired(): Promise<void> {
  if (state.status !== "signed-in") return Promise.resolve();
  const { userId, email } = state;
  if (!userId) {
    set({ status: "signed-out" });
    return persist(deleteStoredSession);
  }
  set({ status: "expired", userId, email });
  return persist(() => writeStoredSession({ token: null, userId, email }));
}

/** Deletes the stored record (sign-out's LAST step) and leaves nobody signed in. */
export function clearSession(): Promise<void> {
  // Signed out in memory even if the Keystore could not delete it: a token left behind was already ended on the server,
  // so the next start meets a 401 and shows "Please sign in".
  return persist(deleteStoredSession).finally(() => set({ status: "signed-out" }));
}

/** Tests only: back to the state at app start. */
export function resetSessionForTests(): void {
  state = { status: "loading" };
  listeners.clear();
  writes = Promise.resolve();
}
