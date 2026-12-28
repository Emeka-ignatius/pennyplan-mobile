import { Stack } from "expo-router";

import { RouteError } from "@/components/shell/route-error";

/** Settings (the avatar in the header): the hub and its pages (profile, reminders, WhatsApp, channels, categories, privacy). The Settings agent's folder. */
export const ErrorBoundary = RouteError;

export default function SettingsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
