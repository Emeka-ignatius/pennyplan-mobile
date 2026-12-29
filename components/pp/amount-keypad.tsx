import { memo, useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { Delete } from "@/components/ui/icons";
import { KEYPAD_ROWS } from "@/components/ui/pending-decisions";
import { Text } from "@/components/ui/text";
import { digitsToKobo, koboToDigits, pressKey, type KeypadKey } from "@/lib/keypad";
import type { Lang } from "@/lib/messages/messages";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { formatNaira } from "@/lib/money";
import { usePalette } from "@/theme/palette";

/**
 * DESIGN.md amount keypad (3×4, 56 px keys, "000" and "k"), with the backspace of SPEC 13.1 item 8. One keypad for
 * quick add, budgets, debts and payments; never a text field for an amount.
 *
 * Controlled: the screen keeps the digits (`useAmountKeypad`) so a closed sheet can keep them as its draft.
 *
 *   const amount = useAmountKeypad(budget?.amountKobo);
 *   <AmountKeypad digits={amount.digits} onPress={amount.press} />
 *   ... amount.kobo  // integer kobo, or null when nothing is typed
 */
export function useAmountKeypad(initialKobo?: number | null) {
  const [digits, setDigits] = useState(() => koboToDigits(initialKobo));
  const press = useCallback((key: KeypadKey) => setDigits((d) => pressKey(d, key)), []);
  const kobo = useMemo(() => digitsToKobo(digits), [digits]);
  return { digits, setDigits, press, kobo, clear: useCallback(() => setDigits(""), []) };
}

export interface AmountKeypadProps {
  digits: string;
  onPress: (key: KeypadKey) => void;
  /** show the amount row (the amount and the backspace) above the keys; off when the screen shows the amount itself */
  showAmount?: boolean;
  lang?: Lang;
  className?: string;
}

const KEY_CLASS = "h-key flex-1 items-center justify-center rounded-pp-md bg-pp-sunken active:bg-pp-outline";

const Key = memo(function Key({ k, onPress, label }: { k: KeypadKey; onPress: (key: KeypadKey) => void; label?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? k} onPress={() => onPress(k)} className={KEY_CLASS} testID={`key-${k}`}>
      <Text variant="headline-md" tabular>
        {k}
      </Text>
    </Pressable>
  );
});

/** The backspace on its own, for a screen that shows the amount in its own box (quick add's Penny Bar). */
export const KeypadBackspace = memo(function KeypadBackspace({ onPress, lang = "EN" }: { onPress: (key: KeypadKey) => void; lang?: Lang }) {
  const { colour } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={uiCopy(lang).keypadBackspace}
      onPress={() => onPress("back")}
      className="h-touch w-touch items-center justify-center rounded-pp-md active:bg-pp-sunken"
      testID="key-back"
    >
      <Delete size={22} strokeWidth={1.75} color={colour("ink-muted")} />
    </Pressable>
  );
});

export const AmountKeypad = memo(function AmountKeypad({ digits, onPress, showAmount = true, lang = "EN", className }: AmountKeypadProps) {
  const words = uiCopy(lang);
  const kobo = digitsToKobo(digits);
  const labels: Partial<Record<KeypadKey, string>> = { "000": words.keypadThreeZeros, k: words.keypadThousand };
  return (
    <View className={className} accessibilityLabel={words.keypadLabel}>
      {showAmount ? (
        <View className="mb-2 flex-row items-center justify-between">
          <Text variant="amount-hero" className={kobo === null ? "text-pp-ink-subtle" : "text-pp-ink"} accessibilityLiveRegion="polite" testID="keypad-amount">
            {formatNaira(kobo ?? 0)}
          </Text>
          <KeypadBackspace onPress={onPress} lang={lang} />
        </View>
      ) : null}
      <View className="gap-1.5">
        {KEYPAD_ROWS.map((row) => (
          <View key={row.join("")} className="flex-row gap-1.5">
            {row.map((k) => (
              <Key key={k} k={k} onPress={onPress} label={labels[k]} />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
});
