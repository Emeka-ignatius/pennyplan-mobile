import { memo } from "react";
import { Pressable, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { EntryRow } from "@/components/pp/entry-row";
import { timeLabel } from "@/components/activity/format";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ChevronRight, Plus } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/lang";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";
import { formatNaira } from "@/lib/money";
import { usePalette } from "@/theme/palette";

import type { HomeRange, PaceTip, WeekBar } from "./business-logic";
import { BusinessTile, businessVisual } from "./business-visuals";

/**
 * The pieces of the Business home (B1-BusinessHome, B2-BusinessOnlyHome), each taking props. Losses are never red (SPEC 13.1
 * item 4): a day or period under shows amber words, "Under by ₦3,500". Money in from a sale is green with "+", the rest navy ink.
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
          <Chip label={label} selected={value === key} outlined={value !== key} onPress={() => onChange(key)} className="justify-center" testID={`biz-range-${key}`} />
        </View>
      ))}
    </View>
  );
});

/** The profit as a hero line: "₦18,000", or "Under by ₦3,500" in calm words when costs were higher. */
export function profitWords(netProfitKobo: number, lang: Lang): string {
  return netProfitKobo < 0 ? businessNativeCopy(lang).underBy(formatNaira(-netProfitKobo)) : formatNaira(netProfitKobo);
}

/** The "paid back" ring on the hero (B1-BusinessHome): a 60 px circle, peach on a faint white track, the percent inside. */
const PaidBackRing = memo(function PaidBackRing({ percent, label }: { percent: number; label: string }) {
  const { colour, tint } = usePalette();
  const r = 26;
  const length = 2 * Math.PI * r;
  const done = (Math.max(0, Math.min(100, percent)) / 100) * length;
  return (
    <View accessible accessibilityLabel={label} className="w-[72px] items-center" testID="biz-paid-back">
      <View className="h-[60px] w-[60px] items-center justify-center">
        <Svg width={60} height={60} viewBox="0 0 64 64" style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
          <Circle cx={32} cy={32} r={r} fill="none" stroke={tint("on-hero", 0.18)} strokeWidth={5} />
          {done > 0 ? <Circle cx={32} cy={32} r={r} fill="none" stroke={colour("brand-on-dark")} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${done} ${length}`} /> : null}
        </Svg>
        <Text variant="label-md" weight="bold" className="text-pp-on-hero" tabular>
          {`${percent}%`}
        </Text>
      </View>
    </View>
  );
});

/** The navy hero (B1-BusinessHome): the period's profit, "from ₦45,000 sold", and the ring of how much put in has come back. */
export const ProfitHero = memo(function ProfitHero({ label, netProfitKobo, salesKobo, paidBackPercent, onPress, lang }: { label: string; netProfitKobo: number; salesKobo: number; paidBackPercent: number | null; onPress: () => void; lang: Lang }) {
  const w = businessNativeCopy(lang);
  const words = profitWords(netProfitKobo, lang);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${words}. ${w.soldFrom(formatNaira(salesKobo))}`} className="rounded-pp-xl bg-pp-hero px-[18px] py-3.5 active:opacity-95 dark:border dark:border-pp-outline" testID="biz-hero">
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text variant="overline" className="text-pp-on-hero">
            {label}
          </Text>
          <Text variant={netProfitKobo < 0 ? "headline-md" : "amount-hero"} className="mt-1.5 text-pp-on-hero" tabular numberOfLines={1} adjustsFontSizeToFit testID="biz-hero-amount">
            {words}
          </Text>
          <Text variant="body-sm" className="mt-2 text-pp-brand-on-dark" tabular>
            {w.soldFrom(formatNaira(salesKobo))}
          </Text>
        </View>
        {paidBackPercent !== null ? (
          <View className="items-center">
            <PaidBackRing percent={paidBackPercent} label={w.paidBack(paidBackPercent)} />
            <Text variant="label-sm" weight="regular" className="mt-0.5 text-center text-pp-on-hero" numberOfLines={2} importantForAccessibility="no">
              {w.paidBackLabel}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

/** The business-only hero (B2-BusinessOnlyHome): this month's profit, the Report pill, and "You keep ₦35 of every ₦100 you sell". */
export const MonthHero = memo(function MonthHero({ netProfitKobo, keep, onReport, lang }: { netProfitKobo: number; keep: number | null; onReport: () => void; lang: Lang }) {
  const w = businessNativeCopy(lang);
  const b = businessWords(lang);
  const s = businessScreenCopy(lang);
  return (
    <Pressable onPress={onReport} accessibilityRole="button" accessibilityLabel={`${s.heroThisMonth}: ${profitWords(netProfitKobo, lang)}`} className="rounded-pp-xl bg-pp-hero p-5 active:opacity-95 dark:border dark:border-pp-outline" testID="biz-hero">
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text variant="overline" className="text-pp-on-hero">
            {s.heroThisMonth}
          </Text>
          <Text variant={netProfitKobo < 0 ? "headline-md" : "amount-hero"} className="mt-2 text-pp-on-hero" tabular numberOfLines={1} adjustsFontSizeToFit testID="biz-hero-amount">
            {profitWords(netProfitKobo, lang)}
          </Text>
        </View>
        <ReportPill label={b.navReport} />
      </View>
      {keep !== null ? (
        <Text variant="body-sm" className="mt-2.5 text-pp-brand-on-dark" tabular testID="biz-keep">
          {w.keepOf100(formatNaira(keep * 100))}
        </Text>
      ) : netProfitKobo < 0 ? (
        <Text variant="body-sm" className="mt-2.5 text-pp-brand-on-dark">
          {b.lossMonth}
        </Text>
      ) : null}
    </Pressable>
  );
});

/** Sold and Costs side by side (B2-BusinessOnlyHome). */
export function SoldCosts({ salesKobo, costsKobo, lang }: { salesKobo: number; costsKobo: number; lang: Lang }) {
  const w = businessNativeCopy(lang);
  return (
    <View className="flex-row gap-3">
      <Card className="flex-1 px-3.5 py-3">
        <Text variant="body-sm" className="text-pp-ink-muted">
          {w.sold}
        </Text>
        <Text variant="title-md" tabular className="mt-0.5" testID="biz-sold">
          {formatNaira(salesKobo)}
        </Text>
      </Card>
      <Card className="flex-1 px-3.5 py-3">
        <Text variant="body-sm" className="text-pp-ink-muted">
          {w.costs}
        </Text>
        <Text variant="title-md" tabular className="mt-0.5" testID="biz-costs">
          {formatNaira(costsKobo)}
        </Text>
      </Card>
    </View>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * "Profit this week": a bar per day, Monday to Sunday. A day under hangs below the line in amber with "under"; a day gone by with
 * nothing logged says "closed"; days to come are faint.
 */
export const WeekBars = memo(function WeekBars({ bars, totalKobo, lang }: { bars: WeekBar[]; totalKobo: number; lang: Lang }) {
  const w = businessNativeCopy(lang);
  const s = businessScreenCopy(lang);
  const top = Math.max(1, ...bars.map((b) => Math.abs(b.netProfitKobo)));
  const profitDays = bars.filter((b) => b.netProfitKobo > 0).length;
  const underDays = bars.filter((b) => b.netProfitKobo < 0).length;
  return (
    <Card className="px-3.5 py-3" testID="biz-week">
      <View className="flex-row items-baseline justify-between">
        <Text variant="label-lg" accessibilityRole="header">
          {w.weekTitle}
        </Text>
        <Text variant="label-lg" weight="bold" tabular className={totalKobo < 0 ? "text-pp-warning" : "text-pp-income"} testID="biz-week-total">
          {totalKobo < 0 ? w.underBy(formatNaira(-totalKobo)) : `+${formatNaira(totalKobo)}`}
        </Text>
      </View>
      <View accessible accessibilityLabel={w.weekBarsLabel(profitDays, underDays)} className="mt-1.5 flex-row gap-2">
        {bars.map((b) => {
          const up = b.netProfitKobo > 0 ? Math.max(3, Math.round((b.netProfitKobo / top) * 32)) : 0;
          const down = b.netProfitKobo < 0 ? Math.max(3, Math.round((-b.netProfitKobo / top) * 6)) : 0;
          const closed = b.quiet && !b.future && !b.today;
          return (
            <View key={b.day} className="flex-1 items-center">
              <View className="h-8 w-full justify-end">{up ? <View className="w-full rounded-t-pp-xs bg-pp-income" style={{ height: up }} /> : null}</View>
              <View className={`h-px w-full ${b.future ? "bg-pp-outline" : "bg-pp-outline-strong"}`} />
              <View className="h-[18px] w-full items-center">
                {down ? (
                  <>
                    <View className="w-full rounded-b-pp-xs bg-pp-warning" style={{ height: down }} />
                    <Text variant="label-sm" className="text-center text-pp-warning" numberOfLines={1}>
                      {w.weekUnder}
                    </Text>
                  </>
                ) : closed ? (
                  <Text variant="label-sm" weight="regular" className="mt-0.5 text-center text-pp-ink-subtle" numberOfLines={1} testID={`biz-week-closed-${b.index}`}>
                    {s.weekClosed}
                  </Text>
                ) : null}
              </View>
              <Text variant="label-sm" weight={b.today ? "bold" : "regular"} className={`mt-0.5 ${b.future ? "text-pp-outline-strong dark:text-pp-handle" : b.today ? "text-pp-ink" : "text-pp-ink-subtle"}`}>
                {DAYS[b.index]}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
});

/** "Money you put in ₦65,200 of ₦250,000": how much of it the profit has earned back (an 8 px orange bar), and Penny's tip. */
export const PutInCard = memo(function PutInCard({ earnedKobo, capitalKobo, percent, tip, lang }: { earnedKobo: number; capitalKobo: number; percent: number; tip: PaceTip | null; lang: Lang }) {
  const w = businessNativeCopy(lang);
  const s = businessScreenCopy(lang);
  const month = (m: number) => new Date(2026, m, 1).toLocaleDateString("en-NG", { month: "long" });
  const tipText = tip ? (tip.kind === "all-back" ? s.tipAllBack : s.tipBackBy(s.paceWhen(tip.part, month(tip.month)))) : null;
  return (
    <Card className="px-3.5 py-3" testID="biz-put-in">
      <View className="flex-row items-baseline justify-between gap-2">
        <Text variant="label-lg" accessibilityRole="header">
          {w.putInTitle}
        </Text>
        <Text variant="body-sm" tabular className="text-pp-ink-muted" testID="biz-put-in-of">
          <Text variant="body-sm" weight="bold" className="text-pp-ink">
            {formatNaira(Math.min(earnedKobo, capitalKobo))}
          </Text>
          {w.putInOf("", formatNaira(capitalKobo))}
        </Text>
      </View>
      <View accessible accessibilityRole="progressbar" accessibilityLabel={w.earnedBackPercent(percent)} accessibilityValue={{ min: 0, max: 100, now: percent }} className="mt-2 h-2 overflow-hidden rounded-full bg-pp-sunken">
        <View className="h-2 rounded-full bg-pp-brand" style={{ width: `${percent}%` }} />
      </View>
      {tipText ? (
        <Text variant="body-sm" className="mt-1.5 text-pp-ink-muted" testID="biz-tip">
          <Text variant="body-sm" weight="semibold" className="text-pp-on-brand-container dark:text-pp-brand">
            {`${s.tipLabel} `}
          </Text>
          {tipText}
        </Text>
      ) : null}
    </Card>
  );
});

/** What a business entry is called (the artboards' words): the cost's category, or Sale / Money put in / Took out. */
export function entryName(e: Pick<LocalEntry, "businessKind" | "businessCategory">, lang: Lang): string {
  const s = businessScreenCopy(lang);
  if (e.businessKind === "COST") return s.costNames[e.businessCategory ?? "OTHER"] ?? s.costNames.OTHER; // a category added after this build reads as Other
  return e.businessKind === "SALE" ? s.kindSaleShort : e.businessKind === "CAPITAL_IN" ? s.kindPutInShort : s.kindTookOutShort;
}

/**
 * One business entry as a row, with its kind or cost tile. `look`:
 *  - "home" (B1-BusinessHome): "Jollof rice" over "8 packs · 1:40 pm" (a note "Jollof rice, 8 packs" is split at its comma)
 *  - "activity" (B1-BusinessActivity, B2-BusinessOnlyHome): the whole note over "Sale · 1:40 pm"
 * Only a sale is green with "+": money put in is not a sale.
 */
export const BusinessRow = memo(function BusinessRow({ entry, channel, divided, onOpen, lang, look = "activity", refused = false }: { entry: LocalEntry; channel: string | null; divided: boolean; onOpen: (id: string) => void; lang: Lang; look?: "home" | "activity"; refused?: boolean }) {
  const name = entryName(entry, lang);
  const note = entry.note?.trim() ?? "";
  const comma = note.indexOf(", ");
  const title = !note ? name : look === "home" && comma > 0 ? note.slice(0, comma) : note;
  const detail = !note ? null : look === "home" ? (comma > 0 ? note.slice(comma + 2) : null) : name;
  return (
    <EntryRow
      id={entry.id}
      title={title}
      detail={detail}
      channel={channel}
      time={timeLabel(entry.occurredAt)}
      amountKobo={entry.amountKobo}
      type={entry.type}
      tile={<BusinessTile visual={businessVisual(entry)} />}
      moneyIn={entry.businessKind === "SALE"}
      pending={!entry.synced}
      refused={refused}
      divided={divided}
      onPress={onOpen}
      lang={lang}
    />
  );
});

/** "Today · sold ₦45,000" and today's business entries, newest first, with "See all 6". */
export const TodaySection = memo(function TodaySection({ entries, salesKobo, channelName, onOpen, onSeeAll, lang, max = 5, look = "home" }: { entries: LocalEntry[]; salesKobo: number; channelName: (id: string | null) => string | null; onOpen: (id: string) => void; onSeeAll: () => void; lang: Lang; max?: number; look?: "home" | "activity" }) {
  const w = businessNativeCopy(lang);
  const shown = entries.slice(0, max);
  return (
    <View className="gap-1" testID="biz-today">
      <View className="h-7 flex-row items-center justify-between">
        <Text variant="label-lg" tabular accessibilityRole="header">
          {w.todaySold(formatNaira(salesKobo))}
        </Text>
        <Pressable onPress={onSeeAll} accessibilityRole="link" hitSlop={10} className="min-h-touch justify-center" testID="biz-see-all">
          <Text variant="label-md" className="text-pp-brand">
            {look === "home" ? w.seeAllCount(entries.length) : businessScreenCopy(lang).seeAll}
          </Text>
        </Pressable>
      </View>
      {shown.length === 0 ? (
        <Card className="px-3.5 py-3">
          <Text variant="body-sm" className="text-pp-ink-muted" testID="biz-today-empty">
            {w.todayEmpty}
          </Text>
        </Card>
      ) : (
        <Card variant="list" testID="biz-today-list">
          {shown.map((e, i) => (
            <BusinessRow key={e.id} entry={e} channel={channelName(e.accountId)} divided={i > 0} onOpen={onOpen} lang={lang} look={look} />
          ))}
        </Card>
      )}
    </View>
  );
});

/**
 * Nothing logged yet (B2-FirstSale's words, in the Home's own place for today's list): what to do first, and the way to start.
 * The rest of the Home stays drawn at ₦0, so the screen keeps its shape from the first day.
 */
export function FirstSaleCard({ onAdd, lang }: { onAdd: () => void; lang: Lang }) {
  const b = businessWords(lang);
  const s = businessScreenCopy(lang);
  return (
    <Card className="gap-3 px-4 py-4" testID="biz-empty">
      <View className="gap-1">
        <Text variant="title-md" accessibilityRole="header">
          {s.firstTitle}
        </Text>
        <Text variant="body-sm" className="text-pp-ink-muted">
          {s.firstBody}
        </Text>
      </View>
      <Button label={b.addToBusiness} icon={Plus} onPress={onAdd} testID="biz-empty-add" />
    </Card>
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

/** The Report pill on the business-only hero (the whole hero opens the report; the pill shows where it goes). */
export function ReportPill({ label }: { label: string }) {
  const { colour, tint } = usePalette();
  return (
    <View importantForAccessibility="no-hide-descendants" className="h-8 flex-row items-center gap-1 rounded-full px-3" style={{ backgroundColor: tint("on-hero", 0.12) }} testID="biz-report-pill">
      <Text variant="label-md" className="text-pp-on-hero">
        {label}
      </Text>
      <ChevronRight size={16} strokeWidth={1.75} color={colour("on-hero")} />
    </View>
  );
}
