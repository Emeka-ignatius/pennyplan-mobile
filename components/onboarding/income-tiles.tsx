import { View } from "react-native";

import type { OnboardingText } from "@/lib/messages-native/onboarding-copy";
import type { MeChanges } from "@/lib/queries/onboarding";

import { ChoiceTile } from "./parts";

export type Income = NonNullable<MeChanges["incomePattern"]>;
export const INCOMES: Income[] = ["DAILY", "WEEKLY", "MONTHLY", "IRREGULAR"];

/**
 * "How does money come in?": four tiles, one choice. `compact` is the two-by-two grid of labels only, for the Both
 * path's "your own money" screen, where places to keep money sit under it.
 *
 * The artboard draws an icon in each row (the web: Sun, CalendarDays, Banknote, TrendingUp). None of them is in
 * components/ui/icons.ts or DESIGN.md's approved icon map yet, so the rows have none until the lead adds them (reported).
 */
export function IncomeTiles({ copy, value, onChange, compact = false }: { copy: OnboardingText; value: Income | null; onChange: (income: Income) => void; compact?: boolean }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={copy.incomeTitle(null)} className={compact ? "flex-row flex-wrap gap-2" : "gap-2.5"}>
      {INCOMES.map((income) => (
        <View key={income} className={compact ? "w-[48.5%]" : "w-full"}>
          <ChoiceTile
            title={copy.income[income].label}
            hint={compact ? undefined : copy.income[income].hint}
            selected={value === income}
            onPress={() => onChange(income)}
            size={compact ? "md" : "lg"}
            role="radio"
            testID={`setup-income-${income}`}
          />
        </View>
      ))}
    </View>
  );
}
