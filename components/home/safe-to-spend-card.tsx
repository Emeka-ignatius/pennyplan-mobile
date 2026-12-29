import { memo } from "react";
import { Pressable, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { wholeNaira } from "@/components/budgets/budget-logic";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import type { components } from "@/lib/api/schema";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { homeNativeCopy } from "@/lib/messages-native/home-copy";
import { formatNaira } from "@/lib/money";
import { usePalette } from "@/theme/palette";

type SafeToSpend = components["schemas"]["SafeToSpendResponse"];
type Budget = components["schemas"]["BudgetResponse"];

/** The thin arc (DESIGN.md): how much of this period's overall budget is left, light orange on the deep blue card. */
function Ring({ fraction, label }: { fraction: number; label: string }) {
  const { colour } = usePalette();
  const f = Math.max(0, Math.min(1, fraction));
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <View className="h-16 w-16 items-center justify-center" accessible accessibilityLabel={label} testID="safe-ring">
      <Svg width={64} height={64} viewBox="0 0 64 64" style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={32} cy={32} r={r} fill="none" stroke={colour("on-hero")} strokeOpacity={0.18} strokeWidth={5} />
        <Circle cx={32} cy={32} r={r} fill="none" stroke={colour("brand-on-dark")} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} />
      </Svg>
      <Text variant="label-md" tabular className="text-pp-on-hero">
        {`${Math.round(f * 100)}%`}
      </Text>
    </View>
  );
}

export interface SafeToSpendCardProps {
  safe: SafeToSpend | undefined;
  budgets: Budget[] | undefined;
  loading: boolean;
  /** today's spend saved on this phone that the server's figure does not include yet */
  notCountedKobo?: number;
  /** "Was ₦4,700 before this spend", just after a save */
  wasKobo?: number | null;
  onOpenBudgets: () => void;
  /** "Set a weekly limit": opens Budgets with the add sheet. Defaults to `onOpenBudgets`. */
  onSetLimit?: () => void;
  lang?: Lang;
}

/**
 * DESIGN.md Safe-to-Spend Card (the Home hero, Main.dc.html): overline, one big number, the ring, one line of context.
 * Tapping opens Budgets. With no number to show it offers "Set a weekly limit" instead (DESIGN.md), and with no signal and
 * nothing kept it says calmly that the number comes back online. Reusable: it takes its data as props.
 */
export const SafeToSpendCard = memo(function SafeToSpendCard({ safe, budgets, loading, notCountedKobo = 0, wasKobo = null, onOpenBudgets, onSetLimit, lang = "EN" }: SafeToSpendCardProps) {
  const copy = homeCopy(lang);
  const words = homeNativeCopy(lang);

  if (loading && !safe) {
    return (
      <View testID="safe-loading">
        <Skeleton className="h-44 rounded-pp-xl" />
      </View>
    );
  }

  if (!safe) {
    return (
      <Card variant="hero" testID="safe-offline">
        <Text variant="overline" className="text-pp-on-hero">
          {copy.safeOverline}
        </Text>
        <Text variant="body-md" className="mt-2 text-pp-brand-on-dark">
          {words.safeOffline}
        </Text>
      </Card>
    );
  }

  // The daily figure in whole naira, rounded DOWN exactly as Budgets shows "safe to spend today" (`wholeNaira`): never kobo, and
  // never a little more than there is. What is left for the period stays as it is, like Budgets' "left" line.
  const left = safe.leftTodayKobo !== null ? wholeNaira(Math.max(0, safe.leftTodayKobo - notCountedKobo)) : null;
  const remaining = safe.remainingInPeriodKobo !== null ? Math.max(0, safe.remainingInPeriodKobo - notCountedKobo) : null;
  const overall = budgets?.find((b) => b.categoryId === null && b.period === safe.period);
  const fraction = overall && overall.amountKobo > 0 ? (overall.remainingKobo - notCountedKobo) / overall.amountKobo : null;
  const pct = fraction === null ? 0 : Math.round(Math.max(0, Math.min(1, fraction)) * 100);

  return (
    <Pressable onPress={onOpenBudgets} accessibilityRole="button" accessibilityHint={words.openBudgets} testID="safe-card" className="rounded-pp-xl bg-pp-hero p-5 active:opacity-90 dark:border dark:border-pp-outline">
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text variant="overline" className="text-pp-on-hero">
            {copy.safeOverline}
          </Text>
          {left !== null ? (
            <Text variant="amount-hero" className="mt-2 text-pp-on-hero" accessibilityLiveRegion="polite" testID="safe-amount">
              {formatNaira(left)}
            </Text>
          ) : null}
        </View>
        {fraction !== null ? <Ring fraction={fraction} label={copy.percentLeft(pct)} /> : null}
      </View>
      {wasKobo !== null && left !== null ? (
        <Text variant="body-sm" tabular className="mt-2.5 text-pp-brand-on-dark" testID="safe-was">
          {words.wasBefore(formatNaira(wholeNaira(wasKobo)))}
        </Text>
      ) : null}
      {remaining !== null ? (
        <Text variant="body-sm" tabular className={`${wasKobo !== null && left !== null ? "mt-0.5" : "mt-2.5"} text-pp-brand-on-dark`}>
          {copy.leftFor(formatNaira(remaining), safe.period, safe.daysLeft)}
        </Text>
      ) : (
        <Text variant="body-sm" className="mt-2.5 text-pp-on-hero">
          {safe.message}
        </Text>
      )}
      {safe.basis !== "budget" ? <Button variant="tonal" label={copy.setLimit} onPress={onSetLimit ?? onOpenBudgets} fullWidth={false} className="mt-4 self-start" testID="safe-set-limit" /> : null}
    </Pressable>
  );
});
