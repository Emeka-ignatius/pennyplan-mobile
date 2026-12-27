import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";

import { EntryList } from "@/components/activity/entry-list";
import { groupByDay, localDayKey, type Period } from "@/components/activity/filters";
import { dayLabel } from "@/components/activity/format";
import { SearchBox } from "@/components/activity/search-box";
import { useLang } from "@/components/home/hooks";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { SkeletonRows } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import { activityCopy } from "@/lib/messages-native/activity-copy";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";
import { formatNaira } from "@/lib/money";
import { useBusinessEntries } from "@/lib/queries/business";
import { useAccountNames } from "@/lib/queries/lookups";

import { filterBusiness, isFilteringBusiness, kindTitle, NO_BUSINESS_FILTERS, salesAndCosts, type BusinessFilters, type KindFilter } from "./business-logic";
import { BusinessEmpty, BusinessPaused } from "./home-parts";
import { useAppSide } from "./use-app-side";

/**
 * Business activity (B1-BusinessActivity; the web's `BusinessActivity`): everything the business logged, by day, newest first,
 * with search, a kind filter (All · Sale · Cost · Capital · Taken out) and a period. Works on the entries on the phone, so it
 * works with no signal. Business entries only: a personal entry never shows here. Tapping one opens the change sheet.
 */
export function BusinessActivity() {
  const lang = useLang();
  const b = businessWords(lang);
  const w = businessNativeCopy(lang);
  const copy = homeCopy(lang);
  const days = activityCopy(lang);
  const { my } = useAppSide();
  const entries = useBusinessEntries();
  const { nameOf: accountName } = useAccountNames();
  const [filters, setFilters] = useState<BusinessFilters>(NO_BUSINESS_FILTERS);
  const set = (patch: Partial<BusinessFilters>) => setFilters((f) => ({ ...f, ...patch }));

  const all = useMemo(() => entries.data ?? [], [entries.data]);
  const matching = useMemo(() => filterBusiness(all, filters, (e) => kindTitle(b, e)), [all, filters, b]);
  const totals = useMemo(() => salesAndCosts(matching), [matching]);
  const groups = useMemo(() => groupByDay(matching), [matching]);
  const today = localDayKey(new Date());
  const open = useCallback((id: string) => router.push({ pathname: "/business/add", params: { entry: id } }), []);

  if (my.status === "paused") return <BusinessPaused onSettings={() => router.push("/business/settings")} lang={lang} />;

  const kinds: [KindFilter, string][] = [
    ["ALL", copy.typeAll],
    ["SALE", b.tabSale],
    ["COST", b.tabCost],
    ["CAPITAL_IN", b.tabCapital],
    ["OWNER_DRAW", b.tabTakenOut],
  ];
  const periods: [Period, string][] = [
    ["ALL", copy.periodAll],
    ["TODAY", copy.periodToday],
    ["WEEK", copy.periodWeek],
    ["MONTH", copy.periodMonth],
  ];

  const header = (
    <View className="gap-3 px-4 pb-3 pt-4">
      <View>
        <Text variant="headline-md" accessibilityRole="header">
          {b.activityTitle}
        </Text>
        <Text variant="body-sm" className="text-pp-ink-muted">
          {my.status === "on" ? `${my.business.name} · ${b.activitySubtitle}` : b.activitySubtitle}
        </Text>
      </View>
      <SearchBox value={filters.query} onChange={(query) => set({ query })} label={copy.searchLabel} placeholder={b.activitySearch} clearLabel={copy.clearSearch} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" accessibilityLabel={b.tabsLabel}>
        {kinds.map(([key, label]) => (
          <Chip key={key} label={label} selected={filters.kind === key} onPress={() => set({ kind: key })} testID={`biz-filter-${key}`} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" accessibilityLabel={w.periodLabel}>
        {periods.map(([key, label]) => (
          <Chip key={key} label={label} selected={filters.period === key} outlined onPress={() => set({ period: key })} testID={`biz-period-${key}`} />
        ))}
      </ScrollView>
      {all.length > 0 ? (
        <View className="flex-row flex-wrap justify-between gap-x-4">
          <Text variant="body-sm" className="text-pp-ink-muted" accessibilityLiveRegion="polite" testID="biz-showing">
            {copy.showing(matching.length, all.length)}
          </Text>
          <Text variant="body-sm" tabular testID="biz-totals">
            {w.dayTotals(formatNaira(totals.salesKobo), formatNaira(totals.costsKobo))}
          </Text>
        </View>
      ) : null}
    </View>
  );

  if (my.status === "loading" || entries.isPending) {
    return (
      <View className="flex-1 bg-pp-canvas" testID="biz-activity-loading">
        {header}
        <View className="mx-4 overflow-hidden rounded-pp-lg border border-pp-outline bg-pp-surface">
          <SkeletonRows count={4} lang={lang} />
        </View>
      </View>
    );
  }

  const empty =
    all.length === 0 ? (
      <View className="px-4">
        <BusinessEmpty onAdd={() => router.push("/business/add")} lang={lang} />
      </View>
    ) : (
      <View className="mx-4 items-center gap-3 rounded-pp-lg border border-dashed border-pp-outline-strong p-6" testID="biz-no-match">
        <Text variant="title-md">{copy.noMatchTitle}</Text>
        <Text variant="body-md" className="text-center text-pp-ink-muted">
          {copy.noMatchBody}
        </Text>
        {isFilteringBusiness(filters) ? <Button variant="tonal" label={copy.clearFilters} onPress={() => setFilters(NO_BUSINESS_FILTERS)} testID="biz-clear-filters" /> : null}
      </View>
    );

  return (
    <View className="flex-1 bg-pp-canvas" testID="biz-activity">
      <EntryList
        groups={groups}
        dayTitle={(g) => {
          const t = salesAndCosts(g.rows);
          return `${dayLabel(g.day, days, today)} · ${w.dayTotals(formatNaira(t.salesKobo), formatNaira(t.costsKobo))}`;
        }}
        dayIn={() => null}
        entryTitle={(e: LocalEntry) => e.note?.trim() || kindTitle(b, e)}
        channelName={(e: LocalEntry) => accountName(e.accountId)}
        onOpen={open}
        header={header}
        empty={empty}
        lang={lang}
        showTile={false}
      />
    </View>
  );
}
