import type { QueryClient } from "@tanstack/react-query";

import { meQuery } from "@/lib/queries/me";
import { ApiProblem } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

import { requestEmailLink, signInWithGoogleIdToken, verifyEmailLink, type AuthProblem, type SendOutcome } from "./auth-api";
import { getGoogleIdToken } from "./google";
import { getSession, setProfile, startSession } from "./session";

/**
 * The sign-in steps the screens call. Each answers with a plain outcome; the screen picks the words (lib/messages
 * `signInCopy`, lib/messages-native `authCopy`). Nothing here clears what the person typed.
 */
export type SignInOutcome = { ok: true } | { ok: false; reason: AuthProblem | "expired" | "cancelled" | "finishing" };

/** How long the "Send it again" button waits. The API allows 3 link requests a minute from one network, 5 an hour per address. */
export const RESEND_SECONDS = 60;

/** A loose check that it looks like an email before we spend one of the person's few link requests on it. */
export const looksLikeEmail = (value: string): boolean => /^\S+@\S+\.\S+$/.test(value.trim());

export function sendEmailLink(email: string): Promise<SendOutcome> {
  return requestEmailLink(email.trim());
}

/**
 * GET /v1/me for the token just received, so the session knows whose diary this is. "offline" leaves the person
 * signed in with the token kept; the "finishing" screen tries again.
 */
export async function finishSignIn(queryClient?: QueryClient): Promise<"done" | "offline" | "expired" | "unavailable"> {
  if (getSession().status !== "signed-in") return "expired";
  try {
    const me = await meQuery.queryFn();
    await setProfile(me.id, me.email);
    queryClient?.setQueryData(keys.me, me);
    return "done";
  } catch (error) {
    if (error instanceof ApiProblem && error.offline) return "offline";
    if (error instanceof ApiProblem && error.status === 401) return "expired"; // the 401 already ended the session
    return "unavailable";
  }
}

async function begin(token: string, queryClient?: QueryClient): Promise<SignInOutcome> {
  // Nothing from a previous person may stay in memory.
  queryClient?.clear();
  await startSession(token);
  const finished = await finishSignIn(queryClient);
  return finished === "done" ? { ok: true } : finished === "expired" ? { ok: false, reason: "expired" } : { ok: false, reason: "finishing" };
}

/** The email link opened the app (Android App Links): exchange its one-time token for a session. */
export async function signInWithEmailLink(linkToken: string, queryClient?: QueryClient): Promise<SignInOutcome> {
  const verified = await verifyEmailLink(linkToken);
  if (!verified.ok) return verified;
  return begin(verified.token, queryClient);
}

/** "Continue with Google": the phone's account sheet, then the API. Closing the sheet is "cancelled" (no message). */
export async function signInWithGoogle(queryClient?: QueryClient): Promise<SignInOutcome> {
  const google = await getGoogleIdToken();
  if (google.type === "cancelled") return { ok: false, reason: "cancelled" };
  if (google.type === "unavailable") return { ok: false, reason: "unavailable" };
  const signedIn = await signInWithGoogleIdToken(google.idToken);
  if (!signedIn.ok) return { ok: false, reason: signedIn.reason === "expired" ? "unavailable" : signedIn.reason };
  return begin(signedIn.token, queryClient);
}
