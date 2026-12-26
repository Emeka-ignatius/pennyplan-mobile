import type { QueryClient } from "@tanstack/react-query";

import { signInWithEmailLink, type SignInOutcome } from "./sign-in";

/**
 * An email link's token can be used ONCE. A screen that draws twice (or opens twice from the same link) must never spend
 * it twice, so each token's attempt is remembered here and shared. A try that never reached the server ("offline") is
 * forgotten, so "Try again" really tries again.
 */
const attempts = new Map<string, Promise<SignInOutcome>>();

export function openEmailLinkOnce(token: string, queryClient?: QueryClient): Promise<SignInOutcome> {
  const known = attempts.get(token);
  if (known) return known;
  const attempt = signInWithEmailLink(token, queryClient).then((outcome) => {
    if (!outcome.ok && outcome.reason === "offline") attempts.delete(token);
    return outcome;
  });
  attempts.set(token, attempt);
  return attempt;
}

export function forgetEmailLinkAttemptsForTests(): void {
  attempts.clear();
}
