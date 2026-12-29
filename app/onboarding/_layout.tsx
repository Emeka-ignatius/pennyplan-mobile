import { Stack } from "expo-router";

import { SetupProvider } from "@/components/onboarding/setup-context";
import { RouteError } from "@/components/shell/route-error";

/**
 * Setup (spec 4.1 item 2), shown when GET /v1/me says it is unfinished (the web's rule: no `onboardedAt` and no income
 * pattern; lib/auth/gate.ts `needsOnboarding`). Each screen is its own route, so the phone's Back button goes back a
 * step; `SetupProvider` keeps what was chosen across them. Paths (components/onboarding/setup-path.ts):
 *   My spending: index (name, language, use) → income → channels → setting-up → first
 *                (setting-up, P1-SettingUp: does the saving while showing it; not counted as a step)
 *   My business: index → business → places → setting-up → sale     (B3-Start, B2-SetupBusiness, B3-Channels, B3-SettingUp, B2-FirstSale)
 *   Both:        index → business → money → setting-up → sale      (… B3-BothStep3 …)
 *                "What you sell" on `business` is required (owner decision 29 Dec 2026)
 * When setup is done, `finishSetup()` (components/onboarding/setup-actions.ts) refreshes GET /v1/me and the gate moves
 * to the tabs by itself. Never navigate there by hand.
 */
export const ErrorBoundary = RouteError;

export default function OnboardingLayout() {
  return (
    <SetupProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </SetupProvider>
  );
}
