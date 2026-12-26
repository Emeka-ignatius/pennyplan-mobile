import { Stack } from "expo-router";

import { RouteError } from "@/components/shell/route-error";

/**
 * Signed in, phone claimed, setup done. A stack: the tabs, plus full screens and sheets that sit above them (each in its
 * own folder: add/, settings/, and any a screen agent adds, e.g. debts/, entry/[id]). New folders need no change here.
 */
export const ErrorBoundary = RouteError;

export default function SignedInLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="add" options={{ presentation: "modal" }} />
    </Stack>
  );
}
