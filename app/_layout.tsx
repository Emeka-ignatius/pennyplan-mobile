import "../global.css";

import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { RouteError } from "@/components/shell/route-error";
import { ToastProvider, useToast } from "@/components/ui/toast";
import { gateFor, type Gate } from "@/lib/auth/gate";
import { GateContext } from "@/lib/auth/gate-context";
import { usePhone } from "@/lib/auth/phone";
import { loadSession, useSession } from "@/lib/auth/session";
import { useSignedInWork } from "@/lib/auth/use-signed-in-work";
import { authCopyEnglish } from "@/lib/messages-native/auth-copy";
import { watchNetwork } from "@/lib/offline-sync/runtime";
import { useAppVersion } from "@/lib/queries/app-version";
import { meQuery } from "@/lib/queries/me";
import { createQueryClient, watchAppFocus } from "@/lib/query/client";
import { FONT_FILES } from "@/theme/font-files";
import { Linking } from "react-native";

// Keep the splash screen up until Inter is ready, so no screen ever draws in the fallback font and then jumps.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** A route that throws while drawing shows calm words and "Try again" (Expo Router's error boundary). */
export const ErrorBoundary = RouteError;

export default function RootLayout() {
  // One client for the life of the app (useState keeps it across re-renders).
  const [queryClient] = useState(createQueryClient);
  useEffect(watchAppFocus, []);
  useEffect(watchNetwork, []);
  // Who is signed in, read from secure storage once (the splash shows meanwhile).
  useEffect(() => {
    void loadSession();
  }, []);
  // A font that can't load (very rare: the files ship inside the app) still lets the app open in the system font.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const ready = fontsLoaded || fontError !== null;
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <ToastProvider>
          <StatusBar style="dark" />
          <Shell />
        </ToastProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

/**
 * Works out the gate (lib/auth/gate.ts) and offers only the routes it allows. When the route on screen stops being
 * allowed, Expo Router goes back to "/" (app/index.tsx), which sends the person where the gate says. Route map:
 * CLAUDE.md "Routes".
 */
function Shell() {
  const session = useSession();
  const phone = usePhone();
  const version = useAppVersion();
  const signedIn = session.status === "signed-in" && session.userId !== null;
  const me = useQuery({ ...meQuery, enabled: signedIn });
  useSignedInWork(session, me.data, phone.claim === "ok" && phone.userId === (signedIn ? session.userId : null));
  useUpdateAvailableNotice(version.advice, version.storeUrl);
  const gate = gateFor({ session, version: version.advice, phone, me: me.data });

  return (
    <GateContext.Provider value={gate}>
      <GuardedStack gate={gate} />
    </GateContext.Provider>
  );
}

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

/** "A new version is ready": a soft toast once per start, with an Update button. Never blocks anything. */
function useUpdateAvailableNotice(advice: string, storeUrl: string | null) {
  const toast = useToast();
  const shown = useRef(false);
  useEffect(() => {
    if (advice !== "available" || shown.current || !storeUrl) return;
    shown.current = true;
    toast.show({ message: authCopyEnglish.updateAvailable, action: { label: authCopyEnglish.updateAction, onPress: () => void Linking.openURL(storeUrl) } });
  }, [advice, storeUrl, toast]);
}
