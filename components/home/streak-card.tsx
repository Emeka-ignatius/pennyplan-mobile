import { memo } from "react";
import { View } from "react-native";

import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { homeNativeCopy } from "@/lib/messages-native/home-copy";

/** At most this many coins are drawn; the words carry the real count. */
const MAX_COINS = 5;

/**
 * The Coin Stack streak (DESIGN.md signature element, Main.dc.html): one coin per day logged in a row, the newest on top
 * in light orange (in dark every coin is light orange on the dark tip, Main-Dark). Celebrates showing up, never how little was spent. Still (no animation on an idle screen).
 */
export function CoinStack({ count }: { count: number }) {
  const coins = Math.max(1, Math.min(MAX_COINS, count));
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" className="w-9 shrink-0 flex-col-reverse items-center" testID="coin-stack">
      {Array.from({ length: coins }, (_, i) => (
        <View key={i} className={`-mt-0.5 h-2 w-7 rounded-full ${i === coins - 1 && count > 0 ? "bg-pp-brand-on-dark" : count > 0 ? "bg-pp-brand dark:bg-pp-brand-on-dark" : "bg-pp-outline-strong"}`} />
      ))}
    </View>
  );
}

export const StreakCard = memo(function StreakCard({ days, checkedInToday, lang = "EN" }: { days: number; checkedInToday: boolean; lang?: Lang }) {
  const copy = homeCopy(lang);
  const words = homeNativeCopy(lang);
  return (
    <Card variant="tip" className="flex-row items-center gap-3" testID="streak-card">
      <CoinStack count={days} />
      <Text variant="body-md" className="flex-1 text-pp-on-brand-container">
        <Text variant="body-md" weight="bold" className="text-pp-on-brand-container">
          {days > 0 ? `${copy.streakLine(days)}.` : copy.streakLine(days)}
        </Text>
        {days > 0 && !checkedInToday ? ` ${words.keepGoing}` : ""}
      </Text>
    </Card>
  );
});
