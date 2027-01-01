import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState, type ComponentRef } from "react";
import { ScrollView, View } from "react-native";

import { dateLine } from "@/components/home/entry-words";
import { useLang, useOnline } from "@/components/home/hooks";
import { OfflineBanner } from "@/components/home/offline-banner";
import { PennyBar } from "@/components/home/penny-bar";
import { HomeTour } from "@/components/onboarding/home-tour";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { usePhone } from "@/lib/auth/phone";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import { sellsOf, useBusinessEntries } from "@/lib/queries/business";
import { useAccountNames } from "@/lib/queries/lookups";
import { useMe } from "@/lib/queries/me";
import { useBusinessState } from "@/lib/queries/onboarding";
import { keys } from "@/lib/query/keys";
import { useScreenFocused } from "@/lib/widget/screen-focus";
import { useBusinessWidgetSnapshot } from "@/lib/widget/use-widget-snapshot";

import { homeFigures, keepOf100, paceTip, salesAndCosts, type HomeRange } from "./business-logic";
import { FirstSaleCard, MonthHero, ProfitHero, PutInCard, RangeChips, SoldCosts, TodaySection, WeekBars } from "./home-parts";
import { BusinessPausedScreen } from "./business-paused";
import { SellsAsk } from "./sells-ask";
import { useAppSide } from "./use-app-side";

/**
 * The Business home. Every number is worked out on the phone from the business entries it holds, with the same maths as the API
 * (the web's way), so it works with no signal and counts an entry the moment it is logged. It never calls anything a balance.
 *
 *  - Someone with both (B1-BusinessHome): Today · This week · Month, the profit hero with the "paid back" ring, the quick-capture
 *    bar with the mic, profit this week, money put in with Penny's tip, then today's entries.
 *  - A business-only account (B2-BusinessOnlyHome): the date and the business's name, this month's profit with "Report" and
 *    "You keep ₦35 of every ₦100", Sold and Costs, the quick-capture bar, today's entries.
 *
 * First visit: B3-BusinessTour's card rings the quick-capture bar once per person (the Home tour's machinery, `tour="business"`).
 * A business set up before "What you sell" was asked gets the one-time card under the bar (SellsAsk); logging never waits for it.
 *
 * With nothing logged yet the screen keeps the same shape at ₦0, and the place of today's list says how to log the first sale
 * (B2-FirstSale's words), so a new business never sees a near-empty screen.
 */
export function BusinessHome() {
  const lang = useLang();
  const b = businessWords(lang);
  const w = businessNativeCopy(lang);
  const s = businessScreenCopy(lang);
  const queryClient = useQueryClient();
  const phone = usePhone();
  const online = useOnline();
  const { side, my } = useAppSide();
  const entries = useBusinessEntries();
  const { nameOf: accountName } = useAccountNames();
  const [range, setRange] = useState<HomeRange>("today");
  const [now, setNow] = useState(() => new Date());
  const barRef = useRef<ComponentRef<typeof View>>(null);
  const me = useMe();
  const server = useBusinessState();

  // Back on this screen (from the add sheet, the background): read the diary again, and move "today" on after midnight.
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      void queryClient.invalidateQueries({ queryKey: keys.activityEntries("business", 0).slice(0, 4) });
    }, [queryClient]),
  );

  const openingCash = my.status === "on" ? my.business.openingCashKobo : null;
  const startedOn = my.status === "on" ? my.business.startedOn : "";
  const f = useMemo(() => (entries.data ? homeFigures(entries.data, openingCash, now) : null), [entries.data, openingCash, now]);
  const tip = useMemo(() => (f?.allTime ? paceTip(f.allTime, startedOn, now) : null), [f, startedOn, now]);
  const add = useCallback(() => router.push("/business/add"), []);
  const speak = useCallback(() => router.push({ pathname: "/business/add", params: { speak: "1" } }), []);
  const openEntry = useCallback((id: string) => router.push({ pathname: "/business/add", params: { entry: id } }), []);
  const seeAll = useCallback(() => router.navigate("/business/activity"), []);
  const report = useCallback(() => router.push("/business/report"), []);
  const offline = online === false || phone.sync === "offline";
  // The home-screen widget shows this Home's own figures while it is in front (the last Home opened wins): never the name.
  const focused = useScreenFocused();
  const widgetFigures = useMemo(() => (my.status === "on" && f ? { soldTodayKobo: salesAndCosts(f.todayEntries).salesKobo, profitMonthKobo: f.ranges.month.netProfitKobo } : null), [my.status, f]);
  useBusinessWidgetSnapshot({ figures: widgetFigures, updatedAt: entries.dataUpdatedAt, lang, active: focused });

  if (my.status === "paused") return <BusinessPausedScreen />;

  if (my.status !== "on" || !f) {
    return (
      <View accessible accessibilityRole="progressbar" accessibilityLabel={b.loadingLabel} className="gap-2 px-4 pt-2" testID="biz-loading">
        <Skeleton className="h-12 rounded-full" />
        <Skeleton className="h-28 rounded-pp-xl" />
        <Skeleton className="h-14 rounded-pp-lg" />
        <Skeleton className="h-28 rounded-pp-lg" />
        <Skeleton className="h-20 rounded-pp-lg" />
      </View>
    );
  }

  const only = side === "business-only";
  const today = salesAndCosts(f.todayEntries);
  const bar = (
    <View ref={barRef} collapsable={false}>
      <PennyBar onOpen={add} onSpeak={speak} speakLabel={s.speakSaleOrCost} micFilled label={w.barLabel} example={w.barExample} lang={lang} />
    </View>
  );
  // only when the server itself says the business never answered (an old phone memory without the field must not ask)
  const ask = server.data?.business && !sellsOf(server.data.business) && me.data?.id ? <SellsAsk business={my.business.name} userId={me.data.id} lang={lang} /> : null;
  const tour = <HomeTour tour="business" targetRef={barRef} />;
  const list = f.isEmpty ? (
    <FirstSaleCard onAdd={add} lang={lang} />
  ) : (
    <TodaySection entries={f.todayEntries} salesKobo={today.salesKobo} channelName={accountName} onOpen={openEntry} onSeeAll={seeAll} lang={lang} look={only ? "activity" : "home"} max={only ? 3 : 5} />
  );

  if (only) {
    const month = f.ranges.month;
    return (
      <View className="flex-1 bg-pp-canvas">
        {offline ? <OfflineBanner pending={phone.pending} lang={lang} /> : null}
        <ScrollView contentContainerClassName="gap-4 px-4 pb-8 pt-4" testID="biz-home">
          <View>
            <Text variant="body-sm" className="text-pp-ink-muted">
              {dateLine(now)}
            </Text>
            <Text variant="headline-md" accessibilityRole="header" className="mt-0.5" testID="biz-name">
              {my.business.name}
            </Text>
          </View>
          <MonthHero netProfitKobo={month.netProfitKobo} keep={keepOf100(month)} onReport={report} lang={lang} />
          <SoldCosts salesKobo={month.salesKobo} costsKobo={month.costOfGoodsKobo + month.operatingCostsKobo} lang={lang} />
          {bar}
          {ask}
          {list}
        </ScrollView>
        {tour}
      </View>
    );
  }

  const showPutIn = f.allTime !== null && f.allTime.capitalInKobo > 0 && f.paidBackPercent !== null;
  return (
    <View className="flex-1 bg-pp-canvas">
      {offline ? <OfflineBanner pending={phone.pending} lang={lang} /> : null}
      <ScrollView contentContainerClassName="gap-2 px-4 pb-8 pt-2" testID="biz-home">
        <RangeChips value={range} onChange={setRange} lang={lang} />
        <ProfitHero
          label={range === "today" ? w.heroToday : range === "week" ? w.heroWeek : w.heroMonth(f.monthName)}
          netProfitKobo={f.ranges[range].netProfitKobo}
          salesKobo={f.ranges[range].salesKobo}
          paidBackPercent={f.paidBackPercent}
          onPress={seeAll}
          lang={lang}
        />
        {bar}
        {ask}
        <WeekBars bars={f.week} totalKobo={f.ranges.week.netProfitKobo} lang={lang} />
        {showPutIn && f.allTime ? <PutInCard earnedKobo={f.allTime.earnedBackKobo ?? 0} capitalKobo={f.allTime.capitalInKobo} percent={f.paidBackPercent ?? 0} tip={tip} lang={lang} /> : null}
        {list}
      </ScrollView>
      {tour}
    </View>
  );
}
