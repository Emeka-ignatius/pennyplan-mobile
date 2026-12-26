import { Stack } from "expo-router";

/**
 * Quick add (the ＋ in the nav), shown above the tabs. The quick-add agent owns this folder. The screen draws its own
 * bottom sheet (scrim + panel), so its card is see-through: once the signed-in layout presents `add` as a transparent
 * modal, Home shows behind the scrim as on the artboards.
 */
export default function AddLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }} />;
}
