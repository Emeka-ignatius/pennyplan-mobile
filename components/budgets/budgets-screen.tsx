import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { Segmented } from "@/components/activity/segmented";
import { useLang } from "@/components/activity/use-lang";
import { CategoryTile } from "@/components/pp/category-tile";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Plus } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { usePalette } from "@/theme/palette";
import { homeCopy, type HomeCopy } from "@/lib/messages/copy";
import { friendlyError, type Lang } from "@/lib/messages/messages";
import { activityCopy } from "@/lib/messages-native/activity-copy";
import { budgetsCopy } from "@/lib/messages-native/budgets-copy";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { formatNaira } from "@/lib/money";
import { useDebts } from "@/lib/queries/debts";
import { useBudgets, type Budget, type BudgetPeriod } from "@/lib/queries/budgets";
import { ApiProblem } from "@/lib/query/api";

import { barTone, defaultPeriod, fillPercent, groupBudgets, hasBothPeriods, perDayKobo, plannedInCategories, statusLine } from "./budget-logic";
import { BudgetSheet, type BudgetTarget } from "./budget-sheet";
import { DebtsRow } from "./debts-row";
import { ProgressBar } from "./progress-bar";

/**
 * Budgets (P4-Budgets, P4-BudgetsEmpty, P4-BudgetNew), personal only. Budgets are worked out by the API from the entries it has,
 * so this screen reads them from GET /v1/budgets and needs a connection to show or change them; with no signal it says so
 * calmly and the "My debts" row (read from the phone) still works. Adding and changing a budget happen in one sheet with the
 * amount keypad.
 *
 * Address: `/budgets?budget=new` opens the add sheet (`&period=MONTH` for a monthly one), so Home's "Set a weekly limit" can
 * link straight to it.
 */
export function BudgetsScreen() {
  const lang = useLang();
  const copy = homeCopy(lang);
  const params = useLocalSearchParams<{ budget?: string; period?: string }>();
  const budgets = useBudgets();
  const debts = useDebts();
  const [chosen, setChosen] = useState<BudgetPeriod | null>(null);
  const [sheet, setSheet] = useState<BudgetTarget | null>(() => (params.budget === "new" ? { kind: "new", period: params.period === "MONTH" ? "MONTH" : "WEEK" } : null));
  const [seenLink, setSeenLink] = useState(params.budget);
  if (params.budget !== seenLink) {
    setSeenLink(params.budget);
    if (params.budget === "new") setSheet({ kind: "new", period: params.period === "MONTH" ? "MONTH" : "WEEK" });
  }

  const { refetch: refetchDebts } = debts;
  useFocusEffect(
    useCallback(() => {
      void refetchDebts();
    }, [refetchDebts]),
  );

  const all = useMemo(() => budgets.data ?? [], [budgets.data]);
  const period = chosen ?? defaultPeriod(all);
  const { overall, categories } = useMemo(() => groupBudgets(all, period), [all, period]);
  const openNew = () => setSheet({ kind: "new", period });

  let body: ReactNode;
  if (budgets.isPending) {
    body = (
      <View accessible accessibilityRole="progressbar" accessibilityLabel={uiCopy(lang).loading} className="gap-3" testID="budgets-loading">
        <Skeleton className="h-40 rounded-pp-xl" />
        <Skeleton className="h-32 rounded-pp-lg" />
      </View>
    );
  } else if (budgets.isError) {
    body = <Problem error={budgets.error} lang={lang} retrying={budgets.isFetching} onRetry={() => void budgets.refetch()} />;
  } else if (all.length === 0) {
    body = (
      <View className="gap-4" testID="budgets-empty">
        <Card variant="hero" className="gap-3">
          <Text variant="overline" className="text-pp-on-hero">
            {copy.safeOverline}
          </Text>
          <Text variant="body-lg" className="text-pp-on-hero">
            {copy.budgetSetOverallBody}
          </Text>
          <Button label={copy.budgetSetOverall("WEEK")} variant="tonal" fullWidth={false} onPress={() => setSheet({ kind: "new", period: "WEEK", all: true })} testID="budgets-set-weekly" />
        </Card>
        <View className="items-center gap-1.5 px-4 py-4">
          <Text variant="title-md" className="text-center">
            {copy.budgetsEmptyTitle}
          </Text>
          <Text variant="body-md" className="text-center text-pp-ink-muted">
            {copy.budgetsEmptyBody}
          </Text>
        </View>
      </View>
    );
  } else {
    body = (
      <View className="gap-3">
        {hasBothPeriods(all) ? (
          <Segmented
            label={activityCopy(lang).periodLabel}
            value={period}
            options={[
              ["WEEK", copy.periodWeek],
              ["MONTH", copy.periodMonth],
            ]}
            onChange={setChosen}
            testID="budgets-period"
          />
        ) : null}
        {overall ? (
          <Hero budget={overall} lang={lang} onPress={() => setSheet({ kind: "edit", id: overall.id })} />
        ) : (
          <Card className="gap-2" testID="budgets-no-overall">
            <Text variant="title-md">{copy.budgetSetOverall(period)}</Text>
            <Text variant="body-md" className="text-pp-ink-muted">
              {copy.budgetSetOverallBody}
            </Text>
            <Button label={copy.budgetSetOverall(period)} variant="tonal" onPress={() => setSheet({ kind: "new", period, all: true })} />
          </Card>
        )}
        {categories.length > 0 ? (
          <View className="gap-2">
            <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
              <Text variant="title-md" accessibilityRole="header">
                {copy.budgetsCategoryTitle}
              </Text>
              <Text variant="body-sm" className="text-pp-ink-subtle" tabular>
                {copy.budgetPlannedLine(formatNaira(plannedInCategories(all, period)))}
              </Text>
            </View>
            <Card variant="list">
              {categories.map((b, i) => (
                <CategoryRow key={b.id} budget={b} copy={copy} lang={lang} divided={i > 0} onPress={() => setSheet({ kind: "edit", id: b.id })} />
              ))}
            </Card>
          </View>
        ) : (
          <Text variant="body-md" className="rounded-pp-lg border border-dashed border-pp-outline-strong p-5 text-center text-pp-ink-muted">
            {copy.budgetNoneThisPeriod(period)}
          </Text>
        )}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-pp-canvas">
      <ScrollView className="flex-1" contentContainerClassName="gap-3 px-4 pb-6 pt-4" testID="budgets-screen">
        <View className="min-h-touch flex-row items-center justify-between gap-3">
          <Text variant="headline-lg" accessibilityRole="header">
            {copy.navBudgets}
          </Text>
          {all.length > 0 ? <Button label={copy.budgetAdd} variant="tonal" icon={Plus} fullWidth={false} onPress={openNew} testID="budgets-add" /> : null}
        </View>
        {body}
        <DebtsRow lang={lang} />
      </ScrollView>
      <BudgetSheet target={sheet} budgets={all} lang={lang} onClose={() => setSheet(null)} onSwitch={setSheet} />
    </View>
  );
}

/** The navy card: what is safe to spend today from the limit on all spending, how much is left, and the bar. Tap to change it. */
function Hero({ budget, lang, onPress }: { budget: Budget; lang: Lang; onPress: () => void }) {
  const copy = homeCopy(lang);
  const words = budgetsCopy(lang);
  const perDay = perDayKobo(budget);
  const over = budget.status === "over";
  const periodWords = budget.period === "WEEK" ? copy.periodWeek : copy.periodMonth;
  const big = over ? copy.budgetOverBy(formatNaira(-budget.remainingKobo)) : formatNaira(perDay ?? 0);
  const { tint } = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={words.heroAria(periodWords.toLowerCase(), big)} onPress={onPress} className="gap-2 rounded-pp-xl bg-pp-hero p-5 active:opacity-90 dark:border dark:border-pp-outline" testID="budgets-hero">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="overline" className="text-pp-on-hero">
          {copy.safeOverline}
        </Text>
        <View className="h-6 justify-center rounded-full px-2.5" style={{ backgroundColor: tint("on-hero", 0.1) }}>
          <Text variant="label-sm" className="text-pp-on-hero">
            {periodWords}
          </Text>
        </View>
      </View>
      <Text variant="amount-hero" className="text-pp-on-hero" testID="budgets-hero-amount">
        {big}
      </Text>
      <Text variant="body-md" className="text-pp-brand-on-dark" tabular>
        {copy.budgetLeftLine(formatNaira(Math.max(0, budget.remainingKobo)), budget.daysLeft)}
      </Text>
      <ProgressBar percent={fillPercent(budget)} label={copy.budgetUsedPct(Math.max(0, Math.round(budget.percentUsed)))} onDark />
      <Text variant="body-sm" className="text-pp-on-hero" tabular>
        {words.heroSpentLine(formatNaira(budget.spentKobo), formatNaira(budget.amountKobo))}
      </Text>
    </Pressable>
  );
}

/** One category limit: tile, name, one kind status line, what is left, and the bar (amber once nearly used up). */
function CategoryRow({ budget, copy, lang, divided, onPress }: { budget: Budget; copy: HomeCopy; lang: Lang; divided: boolean; onPress: () => void }) {
  const warm = barTone(budget.status) === "warning";
  const name = budget.categoryName ?? copy.budgetAllSpending;
  const status = statusLine(budget, copy);
  const left = copy.budgetLeftShort(formatNaira(Math.max(0, budget.remainingKobo)));
  const of = copy.budgetOf(formatNaira(budget.spentKobo), formatNaira(budget.amountKobo));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={budgetsCopy(lang).rowAria(name, left, of, status)} onPress={onPress} className={`gap-2 px-3.5 py-3 active:bg-pp-sunken ${divided ? "border-t border-pp-outline" : ""}`} testID={`budget-row-${budget.id}`}>
      <View className="min-h-touch flex-row items-center gap-3">
        <CategoryTile categoryId={budget.categoryId} type="EXPENSE" />
        <View className="min-w-0 flex-1">
          <Text variant="body-md" weight="semibold" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="body-sm" weight={warm ? "semibold" : "regular"} className={warm ? "text-pp-warning" : "text-pp-ink-muted"} tabular>
            {status}
          </Text>
        </View>
        <View className="items-end">
          <Text variant="body-md" weight="semibold" tabular>
            {left}
          </Text>
          <Text variant="body-sm" className="text-pp-ink-subtle" tabular>
            {of}
          </Text>
        </View>
      </View>
      <ProgressBar percent={fillPercent(budget)} tone={warm ? "warning" : "brand"} label={copy.budgetUsedPct(Math.max(0, Math.round(budget.percentUsed)))} />
    </Pressable>
  );
}

/** Reading failed. No signal is a calm state with one button, not an alarm; anything else says what happened, then what to do. */
function Problem({ error, lang, retrying, onRetry }: { error: unknown; lang: Lang; retrying: boolean; onRetry: () => void }) {
  const copy = homeCopy(lang);
  const offline = error instanceof ApiProblem ? error.offline : error instanceof TypeError;
  const message = offline ? { title: copy.insightsOfflineTitle, body: copy.insightsOfflineBody } : friendlyError(error, lang);
  return (
    <Card className="gap-2" testID={offline ? "budgets-offline" : "budgets-problem"}>
      <Text variant="title-md">{message.title}</Text>
      <Text variant="body-md" className="text-pp-ink-muted">
        {message.body}
      </Text>
      <Button label={copy.tryAgain} variant="secondary" busy={retrying} busyLabel={copy.tryAgain} onPress={onRetry} testID="budgets-retry" />
    </Card>
  );
}
