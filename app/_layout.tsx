import "../global.css";

import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AppTheme } from "@/components/shell/app-theme";
import { GuardedStack } from "@/components/shell/guarded-stack";
import { RouteError } from "@/components/shell/route-error";
import { ToastProvider, useToast } from "@/components/ui/toast";
import { gateFor } from "@/lib/auth/gate";
import { GateContext } from "@/lib/auth/gate-context";
import { subscribeSyncChanges, usePhone } from "@/lib/auth/phone";
import { loadSession, useSession } from "@/lib/auth/session";
import { useSignedInWork } from "@/lib/auth/use-signed-in-work";
import { langOf } from "@/lib/lang";
import { authCopyEnglish } from "@/lib/messages-native/auth-copy";
import { checkNotificationOpen, noteFirstPath } from "@/lib/shell/intro";
import { watchNetwork } from "@/lib/offline-sync/runtime";
import { useAppVersion } from "@/lib/queries/app-version";
import { usePushWork } from "@/lib/push/use-push-work";
import { meQuery } from "@/lib/queries/me";
import { createQueryClient, watchAppFocus } from "@/lib/query/client";
import { keys } from "@/lib/query/keys";
import { FONT_FILES } from "@/theme/font-files";

// Keep the splash screen up until Inter is ready, so no screen ever draws in the fallback font and then jumps.
SplashScreen.preventAutoHideAsync().catch(() => undefined);
// A short fade from the native splash into the first drawn screen (both Deep Blue, so no colour jump).
SplashScreen.setOptions({ duration: 250, fade: true });
// Did a notification tap start the app? Then the splash intro is skipped (lib/shell/intro.ts). Read-only: lib/push opens it.
checkNotificationOpen();

/** A route that throws while drawing shows calm words and "Try again" (Expo Router's error boundary). */
export const ErrorBoundary = RouteError;

export default function RootLayout() {
  // One client for the life of the app (useState keeps it across re-renders).
  const [queryClient] = useState(createQueryClient);
  useEffect(watchAppFocus, []);
  useEffect(watchNetwork, []);
  // After a sync that sent or pulled something, everything worked out from the diary is out of date: refresh it once.
  useEffect(() => subscribeSyncChanges(() => void queryClient.invalidateQueries({ queryKey: keys.derived })), [queryClient]);
  // Who is signed in, read from secure storage once (the splash shows meanwhile).
  useEffect(() => {
    void loadSession();
  }, []);
  // A font that can't load (very rare: the files ship inside the app) still lets the app open in the system font.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const ready = fontsLoaded || fontError !== null;
  useEffect(() => {
    if (!ready) return;
    // Hide the native splash once the first screen has been drawn (the next frame), so nothing blank shows between.
    const frame = requestAnimationFrame(() => SplashScreen.hide());
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <AppTheme>
          <ToastProvider>
            <Shell />
          </ToastProvider>
        </AppTheme>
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
  // Push (M9): registers this phone once it is claimed, opens a tapped notice's screen once the app shows (lib/push).
  const pathname = usePathname();
  // What opened the app: only "/" (the launcher) plays the splash intro; a link starts elsewhere and never waits for it.
  noteFirstPath(pathname);
  usePushWork({ gate, userId: signedIn ? session.userId : null, lang: langOf(me.data?.language), pathname });

  return (
    <GateContext.Provider value={gate}>
      <GuardedStack gate={gate} />
    </GateContext.Provider>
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
