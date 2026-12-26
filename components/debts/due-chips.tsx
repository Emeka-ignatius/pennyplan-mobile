import { ScrollView, View } from "react-native";

import { Chip } from "@/components/ui/chip";
import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/messages/messages";
import { debtsNativeCopy, debtWords } from "@/lib/messages-native/debts-copy";

import { DUE_CHOICES, dueChoiceLabel, type DueChoice } from "./debt-view";

/**
 * When a debt should be cleared, as a row of chips: No date, In 1 week, In 2 weeks, In 1 month, In 3 months. The app has no date
 * picker yet (no new dependency; an owner question), so these presets stand in. `keepLabel` adds a first chip for a date
 * already saved that is not one of the presets ("Due 15 Jan"), so editing never loses it.
 */
export type DueValue = DueChoice | "keep";

export function DueChips({ label, value, onChange, keepLabel, lang }: { label: string; value: DueValue; onChange: (next: DueValue) => void; keepLabel?: string | null; lang: Lang }) {
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  return (
    <View className="gap-2">
      <Text variant="label-md">{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-2 py-1.5" accessibilityLabel={label}>
        {keepLabel ? <Chip label={keepLabel} selected={value === "keep"} onPress={() => onChange("keep")} testID="debt-due-keep" /> : null}
        {DUE_CHOICES.map((choice) => (
          <Chip key={choice} label={dueChoiceLabel(choice, d, n)} selected={value === choice} onPress={() => onChange(choice)} testID={`debt-due-${choice}`} />
        ))}
      </ScrollView>
    </View>
  );
}
