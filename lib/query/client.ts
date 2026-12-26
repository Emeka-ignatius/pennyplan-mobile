import { focusManager, QueryClient } from "@tanstack/react-query";
import { AppState, type AppStateStatus } from "react-native";

import { ApiProblem } from "./api-problem";

/**
 * The app's one QueryClient (made once in app/_layout.tsx).
 * - No retry when there is no signal or the API said no (4xx): retrying cannot help and only drains a 3G battery.
 * - Data stays fresh for 30 s, so moving between screens on a slow phone does not refetch everything.
 * - "Online" follows the phone's network: `watchNetwork()` in `lib/offline-sync/runtime.ts` (started in app/_layout.tsx). It is a hint
 *   only; the outbox syncs on reconnect and foreground whatever it says (`startOfflineSync`).
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failures, error) => {
          if (error instanceof ApiProblem && (error.offline || (error.status >= 400 && error.status < 500))) return false;
          return failures < 2;
        },
      },
    },
  });
}

/**
 * Refetch stale data when the app comes back to the front (the web gets this from window focus).
 * Returns the function that stops watching.
 */
export function watchAppFocus(): () => void {
  const subscription = AppState.addEventListener("change", (status: AppStateStatus) => focusManager.setFocused(status === "active"));
  return () => subscription.remove();
}
