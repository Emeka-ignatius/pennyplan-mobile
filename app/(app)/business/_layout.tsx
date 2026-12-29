import { Stack } from "expo-router";

import { RouteError } from "@/components/shell/route-error";

/**
 * Business mode (the Business agent's folder, M7b), above the personal tabs. A stack: the business tabs (Home · Activity), the report (B2-Report, a page with a back arrow),
 * plus the add/change sheet (drawn by its own screen over a see-through modal, like quick add), Business settings and "Statement
 * sent". URLs: /business, /business/activity, /business/report, /business/add, /business/settings, /business/statement-sent.
 */
export const ErrorBoundary = RouteError;

export default function BusinessLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="add" options={{ presentation: "transparentModal", contentStyle: { backgroundColor: "transparent" } }} />
    </Stack>
  );
}
