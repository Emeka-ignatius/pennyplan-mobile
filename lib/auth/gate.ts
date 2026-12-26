import type { VersionAdvice } from "@/lib/queries/app-version";

import type { PhoneState } from "./phone";
import type { SessionState } from "./session";

/**
 * Which part of the app may show right now. Pure, so the routing rules are tested without a phone. The root layout
 * turns each gate into `Stack.Protected` groups, and `app/index.tsx` sends "/" to `GATE_HOME[gate]`.
 *
 * Order matters: an app too old to talk to the API is blocked first (signed in or not, the outbox untouched); then
 * who is signed in; then the phone's diary; then setup.
 */
export type Gate = "loading" | "update-required" | "signed-out" | "expired" | "finishing" | "phone-fallback" | "onboarding" | "app";

export interface GateInput {
  session: SessionState;
  version: VersionAdvice;
  phone: Pick<PhoneState, "claim" | "userId">;
  /** GET /v1/me as far as we know it: undefined while unknown (offline, loading), which never blocks the diary */
  me?: { incomePattern: string | null; onboardedAt?: string | null } | null;
}

/** The web's rule (app/app/_lib/onboarding.ts `needsOnboarding`): setup is unfinished until `onboardedAt`, and anyone who already said how money comes in is past it. */
export const needsOnboarding = (me: GateInput["me"]): boolean => !!me && !me.onboardedAt && me.incomePattern === null;

export function gateFor({ session, version, phone, me }: GateInput): Gate {
  if (version === "required") return "update-required";
  switch (session.status) {
    case "loading":
      return "loading";
    case "signed-out":
      return "signed-out";
    case "expired":
      return "expired";
  }
  if (!session.userId) return "finishing";
  // Until the phone is known to hold THIS person's diary, no screen may read it (a switch may be setting another person's aside).
  if (phone.userId !== session.userId) return "loading";
  if (phone.claim === "mismatch") return "phone-fallback";
  if (phone.claim !== "ok") return "loading";
  if (needsOnboarding(me)) return "onboarding";
  return "app";
}

/** Where "/" (and any route that just became unavailable) goes for each gate. */
export const GATE_HOME = {
  loading: null,
  "update-required": "/update-required",
  "signed-out": "/sign-in",
  expired: "/session-expired",
  finishing: "/sign-in/finishing",
  "phone-fallback": "/phone-fallback",
  onboarding: "/onboarding",
  app: "/home",
} as const satisfies Record<Gate, string | null>;
