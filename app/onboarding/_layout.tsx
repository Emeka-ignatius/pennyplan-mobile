import { Stack } from "expo-router";

import { RouteError } from "@/components/shell/route-error";

/**
 * Setup (spec 4.1 item 2), shown when GET /v1/me says it is unfinished (the web's rule: no `onboardedAt` and no income
 * pattern; lib/auth/gate.ts `needsOnboarding`). The onboarding agent owns this folder. When setup is done, refresh
 * GET /v1/me (`queryClient.invalidateQueries({ queryKey: keys.me })`) and the gate moves to the tabs by itself.
 */
export const ErrorBoundary = RouteError;

export default function OnboardingLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
