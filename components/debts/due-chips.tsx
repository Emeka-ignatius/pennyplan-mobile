import { ScrollView, View } from "react-native";

import { Chip } from "@/components/ui/chip";
import { DateField } from "@/components/ui/date-field";
import { isDay, todayKey } from "@/components/ui/date-time";
import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/messages/messages";
import { debtsNativeCopy, debtWords } from "@/lib/messages-native/debts-copy";

import { DUE_CHOICES, dueChoiceLabel, shortDay, type DueChoice } from "./debt-view";

/**
 * When a debt should be cleared, as a row of chips: No date, In 1 week, In 2 weeks, In 1 month, In 3 months, and "Pick a date",
 * which opens Android's own date dialog for any day from today on (the chip then shows that day, "15 Jan"). `keepLabel` adds a
 * first chip for a date already saved ("Due 15 Jan"), so editing never loses it.
 *
 * The value is a preset, "keep", or the picked day itself ("2027-01-15"); `dueOnFor` in debt-view.ts turns it into the day to save.
 */
export type DueValue = DueChoice | "keep" | (string & {});

export function DueChips({ label, value, onChange, keepLabel, lang }: { label: string; value: DueValue; onChange: (next: DueValue) => void; keepLabel?: string | null; lang: Lang }) {
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const picked = isDay(value) ? value : null;
  return (
    <View className="gap-2">
      <Text variant="label-md">{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-2 py-1.5" accessibilityLabel={label}>
        {keepLabel ? <Chip label={keepLabel} selected={value === "keep"} onPress={() => onChange("keep")} testID="debt-due-keep" /> : null}
        {DUE_CHOICES.map((choice) => (
          <Chip key={choice} label={dueChoiceLabel(choice, d, n)} selected={value === choice} onPress={() => onChange(choice)} testID={`debt-due-${choice}`} />
        ))}
        <DateField look="chip" label={n.pickDate} value={picked} valueLabel={picked ? shortDay(picked, n) : null} placeholder={n.pickDate} selected={picked !== null} min={todayKey()} onChange={onChange} testID="debt-due-pick" />
      </ScrollView>
    </View>
  );
}
