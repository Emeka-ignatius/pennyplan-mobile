import "../global.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastProvider } from "@/components/ui/toast";
import { createQueryClient, watchAppFocus } from "@/lib/query/client";
import { FONT_FILES } from "@/theme/font-files";

// Keep the splash screen up until Inter is ready, so no screen ever draws in the fallback font and then jumps.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  // One client for the life of the app (useState keeps it across re-renders).
  const [queryClient] = useState(createQueryClient);
  useEffect(watchAppFocus, []);
  // A font that can't load (very rare: the files ship inside the app) still lets the app open in the system font.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const ready = fontsLoaded || fontError !== null;
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <ToastProvider>
            <StatusBar style="dark" />
            <Stack screenOptions={{ headerShown: false }} />
          </ToastProvider>
        </SafeAreaProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
