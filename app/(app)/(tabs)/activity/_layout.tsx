import { Stack } from "expo-router";

/** The Activity tab's own stack. Its screen agent owns this folder: add screens here (e.g. [id].tsx) freely. */
export default function ActivityLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
