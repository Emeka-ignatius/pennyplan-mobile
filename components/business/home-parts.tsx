import { memo } from "react";
import { Pressable, View } from "react-native";

import { EntryRow } from "@/components/pp/entry-row";
import { timeLabel } from "@/components/activity/format";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ChevronRight, Plus } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import type { Lang } from "@/lib/messages/messages";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";
import { formatNaira } from "@/lib/money";
import { usePalette } from "@/theme/palette";

import { kindTitle, type HomeRange, type WeekBar } from "./business-logic";

/**
 * The pieces of the Business home (B1-BusinessHome, B2-BusinessOnlyHome), each taking props. Losses are never red (SPEC 13.1
 * item 4): a day or period under shows amber words, "Under by ₦3,500". Money in is green with "+", money out navy ink.
 */

/** Today · This week · Month: which period the hero shows. */
export const RangeChips = memo(function RangeChips({ value, onChange, lang }: { value: HomeRange; onChange: (r: HomeRange) => void; lang: Lang }) {
  const w = businessNativeCopy(lang);
  const options: [HomeRange, string][] = [
    ["today", w.rangeToday],
    ["week", w.rangeWeek],
    ["month", w.rangeMonth],
  ];
  return (
    <View accessibilityLabel={w.rangeLabel} className="flex-row gap-2" testID="biz-range">
      {options.map(([key, label]) => (
        <View key={key} className="flex-1">
          <Chip label={label} selected={value === key} onPress={() => onChange(key)} className="justify-center" testID={`biz-range-${key}`} />
        </View>
      ))}
    </View>
  );
});

/** The profit as a hero line: "₦18,000", or "Under by ₦3,500" in calm words when costs were higher. */
export function profitWords(netProfitKobo: number, lang: Lang): string {
  return netProfitKobo < 0 ? businessNativeCopy(lang).underBy(formatNaira(-netProfitKobo)) : formatNaira(netProfitKobo);
}

/** The navy hero (B1-BusinessHome): the period's profit, what was sold, and how much of the money put in has come back. */
export const ProfitHero = memo(function ProfitHero({ label, netProfitKobo, salesKobo, paidBackPercent, onPress, lang }: { label: string; netProfitKobo: number; salesKobo: number; paidBackPercent: number | null; onPress: () => void; lang: Lang }) {
  const w = businessNativeCopy(lang);
  const words = profitWords(netProfitKobo, lang);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${words}. ${w.soldFrom(formatNaira(salesKobo))}`} className="rounded-pp-xl bg-pp-hero px-4 py-3.5 active:opacity-95 dark:border dark:border-pp-outline" testID="biz-hero">
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text variant="overline" className="uppercase text-pp-on-hero">
            {label}
          </Text>
          <Text variant={netProfitKobo < 0 ? "headline-md" : "amount-hero"} className="mt-1.5 text-pp-on-hero" tabular testID="biz-hero-amount">
            {words}
          </Text>
          <Text variant="body-sm" className="mt-2 text-pp-brand-on-dark" tabular>
            {w.soldFrom(formatNaira(salesKobo))}
          </Text>
        </View>
        {paidBackPercent !== null ? (
          <View accessible accessibilityLabel={w.paidBack(paidBackPercent)} className="w-[72px] items-center" testID="biz-paid-back">
            <View className="h-[60px] w-[60px] items-center justify-center rounded-full border-4 border-pp-brand-on-dark">
              <Text variant="label-md" weight="bold" className="text-pp-on-hero" tabular>
                {`${paidBackPercent}%`}
              </Text>
            </View>
            <Text variant="label-sm" className="mt-0.5 text-center text-pp-on-hero" numberOfLines={2}>
              {w.paidBackLabel}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

/** "Profit this week": a bar per day, Monday to Sunday. Under days hang below the line in amber with "under"; days to come are empty. */
export const WeekBars = memo(function WeekBars({ bars, totalKobo, lang }: { bars: WeekBar[]; totalKobo: number; lang: Lang }) {
  const w = businessNativeCopy(lang);
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const top = Math.max(1, ...bars.map((b) => Math.abs(b.netProfitKobo)));
  const profitDays = bars.filter((b) => b.netProfitKobo > 0).length;
  const underDays = bars.filter((b) => b.netProfitKobo < 0).length;
  return (
    <Card className="px-3.5 py-3" testID="biz-week">
      <View className="flex-row items-baseline justify-between">
        <Text variant="label-lg" accessibilityRole="header">
          {w.weekTitle}
        </Text>
        <Text variant="label-lg" weight="bold" tabular className={totalKobo < 0 ? "text-pp-warning" : "text-pp-income"}>
          {totalKobo < 0 ? w.underBy(formatNaira(-totalKobo)) : `+${formatNaira(totalKobo)}`}
        </Text>
      </View>
      <View accessible accessibilityLabel={w.weekBarsLabel(profitDays, underDays)} className="mt-1.5 flex-row gap-2">
        {bars.map((b) => {
          const up = b.netProfitKobo > 0 ? Math.max(3, Math.round((b.netProfitKobo / top) * 32)) : 0;
          const down = b.netProfitKobo < 0 ? Math.max(3, Math.round((-b.netProfitKobo / top) * 6)) : 0;
          return (
            <View key={b.day} className="flex-1 items-center">
              <View className="h-8 w-full justify-end">{up ? <View className="w-full rounded-t-pp-xs bg-pp-income" style={{ height: up }} /> : null}</View>
              <View className={`h-px w-full ${b.future ? "bg-pp-outline" : "bg-pp-outline-strong"}`} />
              <View className="h-[18px] w-full">
                {down ? (
                  <>
                    <View className="w-full rounded-b-pp-xs bg-pp-warning" style={{ height: down }} />
                    <Text variant="label-sm" className="text-center text-pp-warning">
                      {w.weekUnder}
                    </Text>
                  </>
                ) : null}
              </View>
              <Text variant="label-sm" weight={b.today ? "bold" : "regular"} className={b.future ? "text-pp-outline-strong dark:text-pp-handle" : b.today ? "text-pp-ink" : "text-pp-ink-subtle"}>
                {days[b.index]}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
});

/** "Money you put in": how much of it the profit has earned back (an 8 px orange bar). */
export const PutInCard = memo(function PutInCard({ earnedKobo, capitalKobo, percent, lang }: { earnedKobo: number; capitalKobo: number; percent: number; lang: Lang }) {
  const w = businessNativeCopy(lang);
  return (
    <Card className="px-3.5 py-3" testID="biz-put-in">
      <View className="flex-row items-baseline justify-between gap-2">
        <Text variant="label-lg" accessibilityRole="header">
          {w.putInTitle}
        </Text>
        <Text variant="body-sm" tabular className="text-pp-ink-muted">
          {w.putInOf(formatNaira(Math.min(earnedKobo, capitalKobo)), formatNaira(capitalKobo))}
        </Text>
      </View>
      <View accessible accessibilityRole="progressbar" accessibilityLabel={w.earnedBackPercent(percent)} accessibilityValue={{ min: 0, max: 100, now: percent }} className="mt-2 h-2 overflow-hidden rounded-full bg-pp-sunken">
        <View className="h-2 rounded-full bg-pp-brand" style={{ width: `${percent}%` }} />
      </View>
    </Card>
  );
});

/** "Cash the business should have": an estimate from what was logged, said so every time (never a balance). */
export const CashCard = memo(function CashCard({ cashKobo, lang }: { cashKobo: number; lang: Lang }) {
  const b = businessWords(lang);
  return (
    <Card className="gap-0.5 px-3.5 py-3" testID="biz-cash">
      <Text variant="label-md" className="text-pp-ink-muted">
        {b.cashShould}
      </Text>
      <Text variant="amount-md" tabular>
        {formatNaira(cashKobo)}
      </Text>
      <Text variant="body-sm" className="text-pp-ink-muted">
        {b.cashNote}
      </Text>
    </Card>
  );
});

/** One business entry as a row: what it is (the cost's category or the kind), the note beside the time, the channel badge. */
export const BusinessRow = memo(function BusinessRow({ entry, channel, divided, onOpen, lang }: { entry: LocalEntry; channel: string | null; divided: boolean; onOpen: (id: string) => void; lang: Lang }) {
  const b = businessWords(lang);
  return (
    <EntryRow
      id={entry.id}
      title={entry.note?.trim() || kindTitle(b, entry)}
      detail={entry.note?.trim() ? kindTitle(b, entry) : null}
      channel={channel}
      time={timeLabel(entry.occurredAt)}
      amountKobo={entry.amountKobo}
      type={entry.type}
      pending={!entry.synced}
      showTile={false}
      divided={divided}
      onPress={onOpen}
      lang={lang}
    />
  );
});

/** "Today · sold ₦45,000" and today's business entries, newest first, with "See all". */
export const TodaySection = memo(function TodaySection({ entries, salesKobo, channelName, onOpen, onSeeAll, lang, max = 5 }: { entries: LocalEntry[]; salesKobo: number; channelName: (id: string | null) => string | null; onOpen: (id: string) => void; onSeeAll: () => void; lang: Lang; max?: number }) {
  const w = businessNativeCopy(lang);
  const shown = entries.slice(0, max);
  return (
    <View className="gap-1" testID="biz-today">
      <View className="h-7 flex-row items-center justify-between">
        <Text variant="label-lg" tabular accessibilityRole="header">
          {salesKobo > 0 ? w.todaySold(formatNaira(salesKobo)) : w.todayTitle}
        </Text>
        <Pressable onPress={onSeeAll} accessibilityRole="link" hitSlop={10} className="min-h-touch justify-center" testID="biz-see-all">
          <Text variant="label-md" className="text-pp-brand">
            {entries.length > 0 ? w.seeAllCount(entries.length) : businessWords(lang).activityTitle}
          </Text>
        </Pressable>
      </View>
      {shown.length === 0 ? (
        <Text variant="body-sm" className="text-pp-ink-muted" testID="biz-today-empty">
          {w.todayEmpty}
        </Text>
      ) : (
        <Card variant="list" testID="biz-today-list">
          {shown.map((e, i) => (
            <BusinessRow key={e.id} entry={e} channel={channelName(e.accountId)} divided={i > 0} onOpen={onOpen} lang={lang} />
          ))}
        </Card>
      )}
    </View>
  );
});

/** Nothing logged yet: one kind line and the way to start. */
export function BusinessEmpty({ onAdd, lang }: { onAdd: () => void; lang: Lang }) {
  const b = businessWords(lang);
  return (
    <View className="items-center gap-4 rounded-pp-lg border border-dashed border-pp-outline-strong p-6" testID="biz-empty">
      <Text variant="body-md" className="text-center text-pp-ink-muted">
        {b.emptyHome}
      </Text>
      <Button label={b.addToBusiness} icon={Plus} onPress={onAdd} testID="biz-empty-add" />
    </View>
  );
}

/** Business mode turned off: the entries are kept; the way back on is in Settings. */
export function BusinessPaused({ onSettings, lang }: { onSettings: () => void; lang: Lang }) {
  const b = businessWords(lang);
  return (
    <View className="gap-4 p-4" testID="biz-paused">
      <Text variant="headline-md" accessibilityRole="header">
        {b.pausedTitle}
      </Text>
      <Text variant="body-md" className="text-pp-ink-muted">
        {b.turnedOffNote}
      </Text>
      <Button label={b.pausedAction} onPress={onSettings} testID="biz-paused-settings" />
    </View>
  );
}

/** The Report pill on the business-only hero. */
export function ReportPill({ label, onPress }: { label: string; onPress: () => void }) {
  const { colour } = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} className="h-8 flex-row items-center gap-1 rounded-full bg-pp-navy px-3 active:opacity-90" testID="biz-report-pill">
      <Text variant="label-md" className="text-pp-on-navy">
        {label}
      </Text>
      <ChevronRight size={16} strokeWidth={2} color={colour("on-navy")} />
    </Pressable>
  );
}
