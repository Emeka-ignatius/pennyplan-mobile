import { memo } from "react";
import { View } from "react-native";

import { WifiOff } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/messages/messages";
import { homeNativeCopy } from "@/lib/messages-native/home-copy";
import { usePalette } from "@/theme/palette";

/**
 * DESIGN.md "States", offline (P2-SavedOffline): a calm amber banner, "You're offline. Entries are saved on this phone.",
 * with the number still waiting. Never red, never blocking: logging works fully.
 */
export const OfflineBanner = memo(function OfflineBanner({ pending, lang = "EN" }: { pending: number; lang?: Lang }) {
  const { colour } = usePalette();
  const words = homeNativeCopy(lang);
  return (
    <View accessibilityRole="summary" accessibilityLiveRegion="polite" className="flex-row items-center gap-2.5 bg-pp-warning-container px-4 py-2.5" testID="offline-banner">
      <WifiOff size={20} strokeWidth={1.75} color={colour("warning")} />
      <Text variant="body-sm" className="flex-1 text-pp-ink">
        {words.offlineBanner}
        {pending > 0 ? (
          <Text variant="body-sm" weight="semibold" className="text-pp-ink">
            {` ${words.waitingCount(pending)}`}
          </Text>
        ) : null}
      </Text>
    </View>
  );
});
