import { memo } from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/text";

/**
 * DESIGN.md channel badge: a 24 px tag with the channel's name ("OPay", "Cash", "Ajo"), sunken grey, muted words,
 * label-sm, 8 px radius. Bank logos are never used. `onSurface="sunken"` puts it on a sunken or tinted row (white tag),
 * as on the Confirm Card.
 */
export const ChannelBadge = memo(function ChannelBadge({ name, onSurface = "surface" }: { name: string; onSurface?: "surface" | "sunken" }) {
  return (
    <View className={`h-badge flex-row items-center self-start rounded-pp-sm px-2 ${onSurface === "sunken" ? "bg-pp-surface" : "bg-pp-sunken"}`}>
      <Text variant="label-sm" className="text-pp-ink-muted" numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
});
