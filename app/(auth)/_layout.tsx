import { Stack } from "expo-router";

import { RouteError } from "@/components/shell/route-error";

/** Signed out (or session ended): sign in, check your email, the email link landing, finishing. Dark stage screens. */
export const ErrorBoundary = RouteError;

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: "fade" }} />;
}
