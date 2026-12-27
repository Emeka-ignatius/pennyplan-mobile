import { memo } from "react";
import { Pressable } from "react-native";

import { Sparkle } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { colour } from "@/theme/colors";

/**
 * The Penny Bar on Home (DESIGN.md signature element, Main.dc.html): 56 px, white, 16 px radius, the orange spark and
 * "What did you spend on?". One tap opens quick add on Type, with the keypad ready.
 *
 * The artboard's trailing mic ("Speak your spend") is left out until the app has a microphone module (see the
 * report's blockers); a mic that cannot record would only disappoint.
 */
export const PennyBar = memo(function PennyBar({ onOpen, lang = "EN", label, example }: { onOpen: () => void; lang?: Lang; label?: string; example?: string }) {
  const copy = homeCopy(lang);
  // Optional (the business Home): what the bar says out loud, and the example drawn in it. Left out: today's words.
  const spoken = label ?? copy.pennyLabel;
  const shown = example ?? copy.pennyLabel;
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      testID="penny-bar"
      className="min-h-14 flex-row items-center gap-2.5 rounded-pp-lg border border-pp-outline bg-pp-surface py-1 pl-3.5 pr-1 active:bg-pp-sunken"
    >
      <Sparkle size={22} strokeWidth={1.75} color={colour("brand")} fill={colour("brand")} fillOpacity={0.2} />
      <Text variant="body-lg" className="flex-1 text-pp-ink-subtle" numberOfLines={1}>
        {shown}
      </Text>
    </Pressable>
  );
});
