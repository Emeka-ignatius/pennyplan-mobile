import { View } from "react-native";

import { usePalette } from "@/theme/palette";

/**
 * DESIGN.md `progress-track` / `progress-fill`: an 8 px round bar, sunken track, orange fill (amber once a budget is nearly
 * used up). `onDark` is the navy card's look: a light track and the soft orange fill. The bar is drawn from `percent` (kept in
 * 0..100 here); the words beside it always carry the real figure, so colour is never the only signal.
 */
export function ProgressBar({ percent, label, tone = "brand", onDark = false, testID }: { percent: number; label: string; tone?: "brand" | "warning"; onDark?: boolean; testID?: string }) {
  const { tint } = usePalette();
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  const fill = onDark ? "bg-pp-brand-on-dark" : tone === "warning" ? "bg-pp-warning" : "bg-pp-brand";
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: value }}
      className={`h-2 w-full overflow-hidden rounded-full ${onDark ? "" : "bg-pp-sunken"}`}
      style={onDark ? { backgroundColor: tint("on-hero", 0.2) } : undefined}
      testID={testID}
    >
      <View className={`h-2 rounded-full ${fill}`} style={{ width: `${value}%` }} />
    </View>
  );
}
