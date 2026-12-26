import { Stack } from "expo-router";

import { RouteError } from "@/components/shell/route-error";

/** My Debts, above the tabs (opened from the "My debts" row on Budgets): the list, one debt, and the cleared moment. */
export const ErrorBoundary = RouteError;

export default function DebtsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
