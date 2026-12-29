import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, SectionList, View } from "react-native";

import { groupByDay, localDayKey } from "@/components/activity/filters";
import { useLang } from "@/components/home/hooks";
import { Chip } from "@/components/ui/chip";
import { SkeletonRows } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/lang/words";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";
import { formatNaira } from "@/lib/money";
import { useBusinessEntries } from "@/lib/queries/business";
import { useAccountNames } from "@/lib/queries/lookups";

import { filterBusiness, KIND_OF_FILTER, NO_BUSINESS_FILTERS, profitByDay, shortDay, type ActivityFilter } from "./business-logic";
import { BusinessRow, entryName, FirstSaleCard } from "./home-parts";
import { BusinessPausedScreen } from "./business-paused";
import { useAppSide } from "./use-app-side";

/**
 * Business activity (B1-BusinessActivity): everything the business logged, newest first, under a heading per day with that day's
 * profit ("+₦18,000 profit" in green, "Under by ₦3,500" in amber; worked out from all of the day's entries, whatever the filter).
 * Filters: All · Sales · Costs · Money in · Money out. Works on the entries on the phone, so it works with no signal. Business
 * entries only: a personal entry never shows here. Tapping one opens the change sheet.
 */
export function BusinessActivity() {
  const lang = useLang();
  const b = businessWords(lang);
  const w = businessNativeCopy(lang);
  const s = businessScreenCopy(lang);
  const copy = homeCopy(lang);
  const { my } = useAppSide();
  const entries = useBusinessEntries();
  const { nameOf: accountName } = useAccountNames();
  const [filter, setFilter] = useState<ActivityFilter>("all");

  const all = useMemo(() => entries.data ?? [], [entries.data]);
  const profits = useMemo(() => profitByDay(all), [all]);
  const matching = useMemo(() => filterBusiness(all, { ...NO_BUSINESS_FILTERS, kind: KIND_OF_FILTER[filter] }, (e) => entryName(e, lang)), [all, filter, lang]);
  const sections = useMemo(() => groupByDay(matching).map((g) => ({ key: g.key, data: g.rows })), [matching]);
  const today = localDayKey(new Date());
  const open = useCallback((id: string) => router.push({ pathname: "/business/add", params: { entry: id } }), []);

  if (my.status === "paused") return <BusinessPausedScreen />;

  const filters: [ActivityFilter, string][] = [
    ["all", s.filterAll],
    ["sales", s.filterSales],
    ["costs", s.filterCosts],
    ["in", s.filterIn],
    ["out", s.filterOut],
  ];

  const header = (
    <View>
      <View className="px-4 pt-3">
        <Text variant="headline-md" accessibilityRole="header">
          {b.activityTitle}
        </Text>
        <Text variant="body-sm" className="mt-0.5 text-pp-ink-muted">
          {my.status === "on" ? s.newestFirst(my.business.name) : b.activitySubtitle}
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4 pb-2 pt-3" accessibilityLabel={s.filterLabel} keyboardShouldPersistTaps="handled">
        {filters.map(([key, label]) => (
          <Chip key={key} label={label} selected={filter === key} outlined={filter !== key} onPress={() => setFilter(key)} testID={`biz-filter-${key}`} />
        ))}
      </ScrollView>
    </View>
  );

  if (my.status === "loading" || entries.isPending) {
    return (
      <View className="flex-1 bg-pp-canvas" testID="biz-activity-loading">
        {header}
        <View className="border-t border-pp-outline bg-pp-surface">
          <SkeletonRows count={5} lang={lang} />
        </View>
      </View>
    );
  }

  const empty =
    all.length === 0 ? (
      <View className="px-4 pt-2">
        <FirstSaleCard onAdd={() => router.push("/business/add")} lang={lang} />
      </View>
    ) : (
      <View className="items-center bg-pp-surface px-6 py-8" testID="biz-no-match">
        <Text variant="body-md" className="text-center text-pp-ink-muted">
          {s.noMatch}
        </Text>
      </View>
    );

  return (
    <View className="flex-1 bg-pp-canvas" testID="biz-activity">
      <SectionList
        sections={sections}
        keyExtractor={(e: LocalEntry) => e.id}
        stickySectionHeadersEnabled
        initialNumToRender={12}
        windowSize={7}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerClassName="pb-6"
        renderSectionHeader={({ section }) => {
          const profit = profits.get(section.key) ?? 0;
          return (
            <View accessibilityRole="header" className={`h-10 flex-row items-center justify-between border-b border-pp-outline bg-pp-canvas px-4 ${section.key === sections[0]?.key ? "border-t" : ""}`} testID={`biz-day-${section.key}`}>
              <Text variant="label-md" className="text-pp-ink-muted" numberOfLines={1}>
                {section.key === today ? `${copy.dateToday}, ${shortDay(section.key)}` : shortDay(section.key)}
              </Text>
              <Text variant="label-md" tabular className={profit < 0 ? "text-pp-warning" : "text-pp-income"}>
                {profit < 0 ? w.underBy(formatNaira(-profit)) : s.dayProfit(formatNaira(profit))}
              </Text>
            </View>
          );
        }}
        renderItem={({ item }) => (
          <View className="border-b border-pp-outline">
            <BusinessRow entry={item} channel={accountName(item.accountId)} divided={false} onOpen={open} lang={lang} />
          </View>
        )}
      />
    </View>
  );
}
