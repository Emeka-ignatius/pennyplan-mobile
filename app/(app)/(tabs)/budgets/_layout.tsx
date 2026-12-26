import { Stack } from "expo-router";

/** The Budgets tab's own stack. Its screen agent owns this folder: add screens here (e.g. [id].tsx) freely. */
export default function BudgetsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
