import { memo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Chip } from "@/components/ui/chip";
import { Check } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { BUSINESS_SELLS, type BusinessSells } from "@/lib/business/business-sells";
import type { Lang } from "@/lib/lang";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";

/**
 * "What you sell": the seven choices of the shared `BUSINESS_SELLS`, one picked (owner decision 29 Dec 2026: required, Other is the
 * way out). The names go through the copy system (`sellsNames`).
 *
 * `tone="stage"` (B2-SetupBusiness): 48 px pills in one row that scrolls sideways, light orange when picked, as drawn.
 * `tone="light"` (Settings › Your business, the card on Business Home): the base chips, wrapping, navy when picked with a tick.
 * Tapping the picked one keeps it (a required answer is never cleared by a tap).
 */
export const SellsChips = memo(function SellsChips({ value, onChange, lang, tone = "light", disabled = false }: { value: BusinessSells | null; onChange: (next: BusinessSells) => void; lang: Lang; tone?: "stage" | "light"; disabled?: boolean }) {
  const words = businessOnboardingCopy(lang);
  if (tone === "light") {
    return (
      <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup" accessibilityLabel={words.sellsLabel}>
        {BUSINESS_SELLS.map((s) => (
          <Chip
            key={s}
            label={words.sellsNames[s]}
            selected={value === s}
            icon={value === s ? Check : undefined}
            disabled={disabled}
            onPress={() => onChange(s)}
            testID={`sells-${s}`}
          />
        ))}
      </View>
    );
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={S.row} contentContainerStyle={S.rowContent} accessibilityRole="radiogroup" accessibilityLabel={words.sellsLabel}>
      {BUSINESS_SELLS.map((s) => {
        const on = value === s;
        return (
          <Pressable
            key={s}
            onPress={() => onChange(s)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={words.sellsNames[s]}
            accessibilityState={{ checked: on, disabled }}
            style={S.pill}
            className={`h-touch justify-center rounded-full border active:opacity-90 ${on ? "border-transparent bg-pp-brand-on-dark" : "border-pp-ink-muted bg-pp-hero"}`}
            testID={`sells-${s}`}
          >
            <Text variant="label-lg" className={on ? "text-pp-navy" : "text-pp-on-hero"} numberOfLines={1}>
              {words.sellsNames[s]}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

/** Sizes in style, not classes: the class versions didn't apply on the phone and the words touched the pill edges (29 Dec 2026). The row bleeds to the screen edge and its first pill lines up with the fields. */
const S = StyleSheet.create({
  row: { marginHorizontal: -24, flexGrow: 0 }, // the stage screen pads 24 (px-6)
  rowContent: { gap: 8, paddingHorizontal: 24 },
  pill: { paddingHorizontal: 18, flexShrink: 0 },
});
