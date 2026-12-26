import { Stack } from "expo-router";

import type { Gate } from "@/lib/auth/gate";

/**
 * The root navigator: only the routes the gate allows (lib/auth/gate.ts). When the route on screen stops being allowed,
 * Expo Router goes back to "/" (app/index.tsx), which sends the person where the gate says. Unlisted routes
 * (auth/callback, dev/gallery) are always reachable. Route map: CLAUDE.md "Routes".
 */
export function GuardedStack({ gate }: { gate: Gate }) {
  // While the session is read, the sign-in routes stay open so an email link that started the app is never lost.
  const authOpen = gate === "signed-out" || gate === "expired" || gate === "finishing" || gate === "loading";
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={gate === "update-required"}>
        <Stack.Screen name="(system)/update-required" />
      </Stack.Protected>
      <Stack.Protected guard={gate === "expired"}>
        <Stack.Screen name="(system)/session-expired" />
      </Stack.Protected>
      <Stack.Protected guard={authOpen}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={gate === "phone-fallback"}>
        <Stack.Screen name="(system)/phone-fallback" />
      </Stack.Protected>
      <Stack.Protected guard={gate === "onboarding"}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={gate === "app"}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
    </Stack>
  );
}

