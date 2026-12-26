import "../global.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { watchNetwork } from "@/lib/offline-sync/runtime";
import { createQueryClient, watchAppFocus } from "@/lib/query/client";

export default function RootLayout() {
  // One client for the life of the app (useState keeps it across re-renders).
  const [queryClient] = useState(createQueryClient);
  useEffect(watchAppFocus, []);
  useEffect(watchNetwork, []);
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }} />
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
