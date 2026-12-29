import { router } from "expo-router";
import { Pressable, View } from "react-native";

import { ChevronRight, HandCoins } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/messages/messages";
import { budgetsCopy } from "@/lib/messages-native/budgets-copy";
import { debtWords } from "@/lib/messages-native/debts-copy";
import { formatNaira } from "@/lib/money";
import { useDebts } from "@/lib/queries/debts";
import { usePalette } from "@/theme/palette";

import { pageSummary } from "../debts/debt-view";

/**
 * The way into My Debts from Budgets (P4-Budgets, P4-BudgetsEmpty; SPEC_DEBTS section 10 "Entry points"). It reads the phone's
 * own debts, so it shows with no signal and never waits for the budgets to load. With open debts: what is left and how many
 * people; with none: one calm line.
 */
export function DebtsRow({ lang }: { lang: Lang }) {
  const { colour } = usePalette();
  const d = debtWords(lang);
  const words = budgetsCopy(lang);
  const debts = useDebts();
  if (!debts.data) return null;
  const summary = pageSummary(debts.data);
  const title = summary.openCount > 0 || debts.data.length > 0 ? d.title : d.sectionTitle;
  const subtitle = summary.openCount > 0 ? words.debtsRowOpen(formatNaira(summary.remainingKobo), d.peopleCount(summary.openCount)) : debts.data.length > 0 ? d.allCleared : d.emptyHint;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={() => router.push("/debts")}
      className="min-h-16 flex-row items-center gap-3 rounded-pp-lg border border-pp-outline bg-pp-surface py-3 pl-3.5 pr-2 active:bg-pp-sunken"
      testID="budgets-debts-row"
    >
      <View className="h-10 w-10 items-center justify-center rounded-pp-md bg-pp-sunken">
        <HandCoins size={22} strokeWidth={1.75} color={colour("ink-muted")} />
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="body-md" weight="semibold">
          {title}
        </Text>
        <Text variant="body-sm" className="text-pp-ink-muted" tabular>
          {subtitle}
        </Text>
      </View>
      <View className="h-touch w-10 items-center justify-center">
        <ChevronRight size={22} strokeWidth={1.75} color={colour("ink-subtle")} />
      </View>
    </Pressable>
  );
}
