import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { useLang } from "@/components/activity/use-lang";
import { Segmented } from "@/components/activity/segmented";
import { CategoryTile, categoryToken } from "@/components/pp/category-tile";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sparkle } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { homeCopy, type HomeCopy } from "@/lib/messages/copy";
import { insightsCopy, type InsightsCopy } from "@/lib/messages-native/insights-copy";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { formatNaira, formatNairaShort } from "@/lib/money";
import { useSummary, useWeeklyDigest } from "@/lib/queries/insights";
import { usePalette } from "@/theme/palette";

import { barHeight, breakdown, localDayKey, monthBars, weekBars, type Bar, type TopCategory } from "./insights-math";

/**
 * Insights, light (P3-Insights; SPEC 4.1 item 5): a Week | Month switch, what was spent with one plain sentence, the
 * bars, where it went, and Penny's tip. The numbers come from the API (it works out weeks and days in the person's own
 * time zone) under the `derived` key, so this screen needs a connection; Home and Activity do not. Offline says so
 * calmly and reassures that entries are safe. Every chart has its words first, so nothing depends on seeing it.
 * Ask Penny stays out of v1 (SPEC 4.1).
 */
type Mode = "week" | "month";

export function InsightsScreen() {
  const { colour } = usePalette();
  const lang = useLang();
  const copy = homeCopy(lang);
  const words = insightsCopy(lang);
  const [mode, setMode] = useState<Mode>("week");
  const summary = useSummary(mode);
  const digest = useWeeklyDigest({ enabled: mode === "week" });
  const data = summary.data;

  const { refetch } = summary;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return (
    <ScrollView className="flex-1 bg-pp-canvas" contentContainerClassName="gap-2.5 px-4 pb-6 pt-3">
      <Segmented<Mode>
        label={words.periodGroup}
        value={mode}
        options={[
          ["week", words.week],
          ["month", words.month],
        ]}
        onChange={setMode}
        testID="insights-period"
      />

      {summary.isPending ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={uiCopy(lang).loading} className="gap-2.5" testID="insights-loading">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-36 rounded-pp-lg" />
          <Skeleton className="h-40 rounded-pp-lg" />
        </View>
      ) : summary.isError ? (
        <Card className="gap-1" testID="insights-offline">
          <Text variant="title-md">{copy.insightsOfflineTitle}</Text>
          <Text variant="body-md" className="text-pp-ink-muted">
            {copy.insightsOfflineBody}
          </Text>
          <Button label={copy.tryAgain} variant="ghost" fullWidth={false} onPress={() => void refetch()} className="mt-1 -ml-3" testID="insights-retry" />
        </Card>
      ) : data && data.totals.entryCount === 0 ? (
        <Card className="gap-1 border-dashed" testID="insights-none">
          <Text variant="title-md" className="text-center">
            {copy.insightsNoneTitle}
          </Text>
          <Text variant="body-md" className="text-center text-pp-ink-muted">
            {copy.insightsNoneBody}
          </Text>
        </Card>
      ) : data ? (
        <>
          <View className="px-1" testID="insights-summary">
            <Text variant="overline" className="text-pp-ink-muted">
              {copy.insightsSpentTitle[mode]}
            </Text>
            <Text variant="headline-lg" tabular testID="insights-spent">
              {formatNaira(data.totals.expenseKobo)}
            </Text>
            {summaryLines(copy, mode, data).map((line) => (
              <Text key={line} variant="body-md" tabular className="mt-1">
                {line}
              </Text>
            ))}
          </View>

          <Card className="gap-3">
            <Text variant="label-lg" accessibilityRole="header">
              {mode === "week" ? words.byDayThisWeek : words.byWeekOfMonth(words.monthNames[Number(firstDayOf(data).slice(5, 7)) - 1])}
            </Text>
            <Bars bars={mode === "week" ? weekBars(data.dailySpend, firstDayOf(data), localDayKey(new Date()), words.weekdaysShort) : monthBars(data.dailySpend, firstDayOf(data), localDayKey(new Date()), words.weekSpan)} words={words} />
          </Card>

          <CategoryBreakdown top={data.topCategories} totalKobo={data.totals.expenseKobo} mode={mode} copy={copy} words={words} />

          {mode === "week" && digest.data?.tip.text ? (
            <Card variant="tip" className="flex-row gap-3" testID="insights-tip">
              <Sparkle size={22} strokeWidth={1.75} color={colour("brand")} />
              <Text variant="body-md" className="flex-1 text-pp-on-brand-container">
                <Text variant="body-md" weight="bold" className="text-pp-on-brand-container">
                  {words.tipTitle}
                </Text>{" "}
                {digest.data.tip.text}
              </Text>
            </Card>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

interface SummaryData {
  start: string;
  totals: { expenseKobo: number; entryCount: number };
  previous: { expenseKobo: number };
  topCategories: TopCategory[];
  dailySpend: { date: string; expenseKobo: number }[];
}

/** The first day the API's period covers, as a calendar day. */
const firstDayOf = (data: SummaryData) => data.dailySpend[0]?.date.slice(0, 10) ?? localDayKey(new Date(data.start));

/**
 * The words above the chart, as the web says them: what was spent and where most of it went; then, for a period still
 * running, last period's total (a half-finished week is never called "less" than a whole one).
 */
export function summaryLines(copy: HomeCopy, mode: Mode, data: SummaryData): string[] {
  const spent = formatNaira(data.totals.expenseKobo);
  const lead = data.topCategories.filter((c) => c.spentKobo > 0).slice(0, 2);
  const first = lead.length > 0 ? copy.pacingLine(spent, data.totals.entryCount, copy.andJoin(lead.map((c) => c.name)), Math.round(lead.reduce((s, c) => s + c.percentOfSpending, 0))) : copy.spentOnlyLine(spent, data.totals.entryCount);
  const before = data.previous.expenseKobo > 0 ? copy.insightsBeforeWas(mode === "week" ? copy.periodLastWeek : copy.periodLastMonth, formatNaira(data.previous.expenseKobo)) : null;
  return [first, before].filter((x): x is string => Boolean(x));
}

/** Plain bars (DESIGN.md "Insights and charts"): the current day or week orange, the rest navy at 30%, not-yet as stubs. */
function Bars({ bars, words }: { bars: Bar[]; words: InsightsCopy }) {
  const { colour, otherBar } = usePalette();
  const biggest = Math.max(0, ...bars.map((b) => b.expenseKobo));
  return (
    <View className="h-[100px] flex-row items-end gap-2" testID="insights-bars">
      {bars.map((b) => {
        const nothing = b.expenseKobo <= 0;
        return (
          <View
            key={b.key}
            accessible
            accessibilityRole="image"
            accessibilityLabel={nothing ? words.barNothingYet(b.label) : words.barSpoken(b.label, formatNaira(b.expenseKobo))}
            className="flex-1 items-center justify-end gap-1"
            testID={`bar-${b.key}`}
          >
            <Text variant="label-sm" tabular className={b.current ? "text-pp-brand" : "text-pp-ink-muted"} numberOfLines={1}>
              {nothing ? "" : formatNairaShort(b.expenseKobo).replace("₦", "")}
            </Text>
            <View
              className="w-full rounded-t-pp-xs"
              style={{ height: barHeight(b.expenseKobo, biggest), backgroundColor: nothing ? colour("sunken") : b.current ? colour("brand") : otherBar }}
            />
            <Text variant="label-sm" weight={b.current ? "bold" : "semibold"} className={b.current ? "text-pp-brand" : "text-pp-ink-muted"} numberOfLines={1}>
              {b.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** "Where it went": one stacked bar and the ranked list (no pie, DESIGN.md). A row opens those entries in Activity. */
function CategoryBreakdown({ top, totalKobo, mode, copy, words }: { top: TopCategory[]; totalKobo: number; mode: Mode; copy: HomeCopy; words: InsightsCopy }) {
  const { colour } = usePalette();
  const parts = breakdown(top, totalKobo);
  if (parts.length === 0) return null;
  const period = mode === "week" ? "WEEK" : "MONTH";
  const lead = parts.find((p) => !p.isRest);
  const open = (categoryId: string | null) => router.navigate({ pathname: "/activity", params: { period, type: "EXPENSE", ...(categoryId ? { category: categoryId } : {}) } });
  return (
    <Card className="gap-3" testID="insights-breakdown">
      <View className="flex-row items-center justify-between">
        <Text variant="label-lg" accessibilityRole="header">
          {copy.byCategoryTitle}
        </Text>
        <Button label={words.seeEntries} variant="ghost" fullWidth={false} onPress={() => open(null)} className="-mr-3" testID="insights-see-entries" />
      </View>
      {lead ? (
        <Text variant="body-md" tabular>
          {copy.insightsTop(lead.name, Math.round(lead.percent))}
        </Text>
      ) : null}
      <View accessible accessibilityRole="image" accessibilityLabel={words.splitSpoken} className="h-3 flex-row gap-0.5 overflow-hidden rounded-full">
        {parts.map((p) => (
          <View key={p.id} style={{ flex: p.percent, backgroundColor: p.isRest ? colour("outline-strong") : colour(categoryToken(p.categoryId, "EXPENSE")) }} />
        ))}
      </View>
      <View>
        {parts.map((p, i) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`${p.isRest ? copy.everythingElse : p.name}, ${formatNaira(p.spentKobo)}, ${Math.round(p.percent)}%`}
            disabled={p.isRest || !p.categoryId}
            onPress={() => open(p.categoryId)}
            className={`min-h-14 flex-row items-center gap-3 py-2 active:bg-pp-sunken ${i ? "border-t border-pp-outline" : ""}`}
            testID={`insights-category-${p.id}`}
          >
            {p.isRest ? <View className="h-10 w-10 rounded-pp-md bg-pp-sunken" /> : <CategoryTile categoryId={p.categoryId} type="EXPENSE" />}
            <Text variant="body-md" weight="semibold" className="flex-1" numberOfLines={1}>
              {p.isRest ? copy.everythingElse : p.name}
            </Text>
            <Text variant="body-sm" tabular className="text-pp-ink-muted">
              {Math.round(p.percent)}%
            </Text>
            <Text variant="amount-md" className="min-w-16 text-right">
              {formatNaira(p.spentKobo)}
            </Text>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}
