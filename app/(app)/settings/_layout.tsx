import { Stack } from "expo-router";

/** Settings (the avatar in the header). The Settings agent owns this folder. */
export default function SettingsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
