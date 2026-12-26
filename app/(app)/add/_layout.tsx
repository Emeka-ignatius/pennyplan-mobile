import { Stack } from "expo-router";

/** Quick add (the ＋ in the nav), shown above the tabs. The quick-add agent owns this folder. */
export default function AddLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
