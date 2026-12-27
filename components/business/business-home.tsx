import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";

import { dateLine } from "@/components/home/entry-words";
import { useLang, useOnline } from "@/components/home/hooks";
import { OfflineBanner } from "@/components/home/offline-banner";
import { PennyBar } from "@/components/home/penny-bar";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { usePhone } from "@/lib/auth/phone";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import { formatNaira } from "@/lib/money";
import { useBusinessEntries } from "@/lib/queries/business";
import { useAccountNames } from "@/lib/queries/lookups";
import { keys } from "@/lib/query/keys";

import { homeFigures, keepOf100, salesAndCosts, type HomeRange } from "./business-logic";
import { BusinessEmpty, BusinessPaused, CashCard, ProfitHero, PutInCard, ReportPill, TodaySection, WeekBars, RangeChips } from "./home-parts";
import { useAppSide } from "./use-app-side";

/**
 * The Business home. Every number is worked out on the phone from the business entries it holds, with the same maths as the API
 * (the web's way), so it works with no signal and counts an entry the moment it is logged. It never calls anything a balance.
 *
 *  - Someone with both (B1-BusinessHome): Today · This week · Month, the profit hero with "paid back", the business Penny Bar,
 *    profit this week, money put in, today's entries, the cash estimate.
 *  - A business-only account (B2-BusinessOnlyHome): the date and the business's name, this month's profit with "Report" and
 *    "You keep ₦35 of every ₦100", Sold and Costs, the Penny Bar, today's entries, the cash estimate.
 */
export function BusinessHome() {
  const lang = useLang();
  const b = businessWords(lang);
  const w = businessNativeCopy(lang);
  const queryClient = useQueryClient();
  const phone = usePhone();
  const online = useOnline();
  const { side, my } = useAppSide();
  const entries = useBusinessEntries();
  const { nameOf: accountName } = useAccountNames();
  const [range, setRange] = useState<HomeRange>("today");
  const [now, setNow] = useState(() => new Date());

  // Back on this screen (from the add sheet, the background): read the diary again, and move "today" on after midnight.
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      void queryClient.invalidateQueries({ queryKey: keys.activityEntries("business", 0).slice(0, 4) });
    }, [queryClient]),
  );

  const openingCash = my.status === "on" ? my.business.openingCashKobo : null;
  const f = useMemo(() => (entries.data ? homeFigures(entries.data, openingCash, now) : null), [entries.data, openingCash, now]);
  const add = useCallback(() => router.push("/business/add"), []);
  const openEntry = useCallback((id: string) => router.push({ pathname: "/business/add", params: { entry: id } }), []);
  const seeAll = useCallback(() => router.navigate("/business/activity"), []);
  const offline = online === false || phone.sync === "offline";

  if (my.status === "paused") return <BusinessPaused onSettings={() => router.push("/business/settings")} lang={lang} />;

  if (my.status !== "on" || !f) {
    return (
      <View accessible accessibilityRole="progressbar" accessibilityLabel={b.loadingLabel} className="gap-4 p-4" testID="biz-loading">
        <Skeleton className="h-12 rounded-pp-md" />
        <Skeleton className="h-28 rounded-pp-xl" />
        <Skeleton className="h-14 rounded-pp-lg" />
        <Skeleton className="h-24 rounded-pp-lg" />
      </View>
    );
  }

  const only = side === "business-only";
  const today = salesAndCosts(f.todayEntries);
  const bar = <PennyBar onOpen={add} label={w.barLabel} example={w.barExample} lang={lang} />;
  const todaySection = <TodaySection entries={f.todayEntries} salesKobo={today.salesKobo} channelName={accountName} onOpen={openEntry} onSeeAll={seeAll} lang={lang} />;
  const cash = f.allTime ? <CashCard cashKobo={f.allTime.cashEstimateKobo} lang={lang} /> : null;

  return (
    <View className="flex-1 bg-pp-canvas">
      {offline ? <OfflineBanner pending={phone.pending} lang={lang} /> : null}
      <ScrollView contentContainerClassName={only ? "gap-4 px-4 pb-8 pt-4" : "gap-2 px-4 pb-8 pt-2"} testID="biz-home">
        {only ? (
          <View>
            <Text variant="body-sm" className="text-pp-ink-muted">
              {dateLine(now)}
            </Text>
            <Text variant="headline-md" accessibilityRole="header" className="mt-0.5" testID="biz-name">
              {my.business.name}
            </Text>
          </View>
        ) : (
          <RangeChips value={range} onChange={setRange} lang={lang} />
        )}

        {f.isEmpty ? (
          <>
            {only ? null : (
              <Text variant="headline-md" accessibilityRole="header" testID="biz-name">
                {my.business.name}
              </Text>
            )}
            <BusinessEmpty onAdd={add} lang={lang} />
          </>
        ) : only ? (
          <>
            <Card variant="hero" testID="biz-hero">
              <View className="flex-row items-start justify-between gap-3">
                <View className="min-w-0 flex-1">
                  <Text variant="overline" className="uppercase text-pp-on-hero">
                    {w.heroMonth(f.monthName)}
                  </Text>
                  <Text variant={f.ranges.month.netProfitKobo < 0 ? "headline-md" : "amount-hero"} className="mt-2 text-pp-on-hero" tabular testID="biz-hero-amount">
                    {f.ranges.month.netProfitKobo < 0 ? w.underBy(formatNaira(-f.ranges.month.netProfitKobo)) : formatNaira(f.ranges.month.netProfitKobo)}
                  </Text>
                </View>
                <ReportPill label={b.navReport} onPress={() => router.navigate("/business/report")} />
              </View>
              {keepOf100(f.ranges.month) !== null ? (
                <Text variant="body-sm" className="mt-2.5 text-pp-brand-on-dark" tabular testID="biz-keep">
                  {w.keepOf100(formatNaira((keepOf100(f.ranges.month) ?? 0) * 100))}
                </Text>
              ) : f.ranges.month.netProfitKobo < 0 ? (
                <Text variant="body-sm" className="mt-2.5 text-pp-brand-on-dark">
                  {b.lossMonth}
                </Text>
              ) : null}
            </Card>
            <View className="flex-row gap-3">
              <Card className="flex-1 px-3.5 py-3">
                <Text variant="body-sm" className="text-pp-ink-muted">
                  {w.sold}
                </Text>
                <Text variant="title-md" tabular className="mt-0.5" testID="biz-sold">
                  {formatNaira(f.ranges.month.salesKobo)}
                </Text>
              </Card>
              <Card className="flex-1 px-3.5 py-3">
                <Text variant="body-sm" className="text-pp-ink-muted">
                  {w.costs}
                </Text>
                <Text variant="title-md" tabular className="mt-0.5" testID="biz-costs">
                  {formatNaira(f.ranges.month.costOfGoodsKobo + f.ranges.month.operatingCostsKobo)}
                </Text>
              </Card>
            </View>
          </>
        ) : (
          <ProfitHero
            label={range === "today" ? w.heroToday : range === "week" ? w.heroWeek : w.heroMonth(f.monthName)}
            netProfitKobo={f.ranges[range].netProfitKobo}
            salesKobo={f.ranges[range].salesKobo}
            paidBackPercent={f.paidBackPercent}
            onPress={() => router.navigate("/business/report")}
            lang={lang}
          />
        )}

        {bar}

        {!f.isEmpty && !only ? <WeekBars bars={f.week} totalKobo={f.ranges.week.netProfitKobo} lang={lang} /> : null}
        {!f.isEmpty && !only && f.allTime && f.allTime.capitalInKobo > 0 && f.paidBackPercent !== null ? (
          <PutInCard earnedKobo={f.allTime.earnedBackKobo ?? 0} capitalKobo={f.allTime.capitalInKobo} percent={f.paidBackPercent} lang={lang} />
        ) : null}
        {f.isEmpty ? null : todaySection}
        {f.isEmpty ? null : cash}
      </ScrollView>
    </View>
  );
}
