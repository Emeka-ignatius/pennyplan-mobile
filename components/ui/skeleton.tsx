import { View } from "react-native";

import type { Lang } from "@/lib/messages/messages";
import { uiCopy } from "@/lib/messages-native/ui-copy";

/**
 * DESIGN.md "Skeletons for loading lists and cards; never a full-page spinner." A still sunken block: no shimmer (no
 * looping animation on a cheap phone, DESIGN.md "Motion"). Size it with classes: `<Skeleton className="h-6 w-32" />`.
 */
export function Skeleton({ className }: { className?: string }) {
  return <View accessible={false} importantForAccessibility="no-hide-descendants" className={`rounded-pp-sm bg-pp-sunken ${className ?? ""}`} />;
}

/** A loading entry row (64 px: tile, two lines, amount) for lists; screen readers hear one "Loading". */
export function SkeletonRows({ count = 3, lang = "EN" }: { count?: number; lang?: Lang }) {
  return (
    <View accessible accessibilityLabel={uiCopy(lang).loading} accessibilityRole="progressbar">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} className={`min-h-row flex-row items-center gap-3 px-3.5 py-2.5 ${i ? "border-t border-pp-outline" : ""}`}>
          <Skeleton className="h-10 w-10 rounded-pp-md" />
          <View className="flex-1 gap-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </View>
          <Skeleton className="h-4 w-16" />
        </View>
      ))}
    </View>
  );
}
