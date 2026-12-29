import { memo, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { ClipboardPaste, Mic, Sparkle } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/lang/words";
import type { Lang } from "@/lib/lang/messages";
import { captureCopy } from "@/lib/messages-native/capture-copy";
import { usePalette } from "@/theme/palette";

/** A 48 px icon button at the end of the bar (DESIGN.md: 48 px targets). */
function BarButton({ onPress, label, testID, filled = false, children }: { onPress: () => void; label: string; testID: string; filled?: boolean; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} className={`h-touch w-touch items-center justify-center rounded-pp-md ${filled ? "bg-pp-brand-container active:opacity-90" : "active:bg-pp-sunken"}`}>
      {children}
    </Pressable>
  );
}

/**
 * The Penny Bar on Home (DESIGN.md signature element, Main.dc.html): 56 px, white, 16 px radius, the orange spark and
 * "What did you spend on?". One tap opens quick add on Type, with the keypad ready.
 *
 * Optional trailing buttons (given by the screen): Paste, which reads the clipboard ONLY when tapped (the screen opens
 * Paste alert with the words), and the mic ("Speak your spend"), which opens quick add on Speak. DESIGN.md shows Paste
 * only when the clipboard holds a bank alert; telling that would mean reading the clipboard unasked, so it is always shown.
 */
export const PennyBar = memo(function PennyBar({
  onOpen,
  onSpeak,
  onPaste,
  lang = "EN",
  label,
  example,
  speakLabel,
  micFilled = false,
}: {
  onOpen: () => void;
  onSpeak?: () => void;
  onPaste?: () => void;
  lang?: Lang;
  label?: string;
  example?: string;
  /** what the mic says out loud (the business Home: "Speak a sale or cost") */
  speakLabel?: string;
  /** the mic on a peach square (B1-BusinessHome), not a plain icon */
  micFilled?: boolean;
}) {
  const { colour } = usePalette();
  const copy = homeCopy(lang);
  const words = captureCopy(lang);
  // Optional (the business Home): what the bar says out loud, and the example drawn in it. Left out: today's words.
  const spoken = label ?? copy.pennyLabel;
  const shown = example ?? copy.pennyLabel;
  return (
    <View className="min-h-14 flex-row items-center rounded-pp-lg border border-pp-outline bg-pp-surface pr-1">
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={spoken} testID="penny-bar" className="min-h-14 flex-1 flex-row items-center gap-2.5 rounded-pp-lg py-1 pl-3.5 active:bg-pp-sunken">
        <Sparkle size={22} strokeWidth={1.75} color={colour("brand")} fill={colour("brand")} fillOpacity={0.2} />
        <Text variant="body-lg" className="flex-1 text-pp-ink-subtle" numberOfLines={1}>
          {shown}
        </Text>
      </Pressable>
      {onPaste ? (
        <BarButton onPress={onPaste} label={words.pasteAlert} testID="penny-bar-paste">
          <ClipboardPaste size={22} strokeWidth={1.75} color={colour("ink-muted")} />
        </BarButton>
      ) : null}
      {onSpeak ? (
        <BarButton onPress={onSpeak} label={speakLabel ?? words.speakStart} testID="penny-bar-mic" filled={micFilled}>
          <Mic size={22} strokeWidth={1.75} color={colour(micFilled ? "on-brand-container" : "brand")} />
        </BarButton>
      ) : null}
    </View>
  );
});
