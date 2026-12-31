import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLang, useOnline } from "@/components/home/hooks";
import { PennyMascot } from "@/components/onboarding/penny-mascot";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronLeft, Mail } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { usePhone } from "@/lib/auth/phone";
import { friendlyError } from "@/lib/lang/messages";
import { businessNativeCopy, businessWords, statementWords } from "@/lib/messages-native/business-copy";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import { formatNaira } from "@/lib/money";
import { requestBusinessStatement, useBusinessEntries } from "@/lib/queries/business";
import { ApiProblem } from "@/lib/query/api";
import { usePalette } from "@/theme/palette";

import { dayWords, rangeWords, reportChoiceRange, reportFigures, shortDay, shortSpan, soldMost, statementProblem, type ReportChoice } from "./business-logic";
import { profitWords } from "./home-parts";
import { BusinessPausedScreen } from "./business-paused";
import { useAppSide } from "./use-app-side";

/** The cost bar's shades, darkest first (B2-Report: navy to light slate; in dark the bars use the chart tokens). */
const SHADES = ["ink", "ink-muted", "ink-subtle"] as const;

function Row({ label, hint, value, strong = false, first = false, tone }: { label: string; hint?: string; value: string; strong?: boolean; first?: boolean; tone?: "income" | "warning" }) {
  return (
    <View className={`min-h-touch flex-row items-center justify-between gap-3 py-2 ${first ? "" : strong ? "border-t border-pp-ink" : "border-t border-pp-outline"}`}>
      <View className="min-w-0 flex-1">
        <Text variant={strong ? "label-lg" : "body-md"} weight={strong ? "bold" : "regular"}>
          {label}
        </Text>
        {hint ? (
          <Text variant="body-sm" className="text-pp-ink-subtle">
            {hint}
          </Text>
        ) : null}
      </View>
      <Text variant={strong ? "title-md" : "label-lg"} weight={strong ? "bold" : "semibold"} tabular className={tone === "income" ? "text-pp-income" : tone === "warning" ? "text-pp-warning" : "text-pp-ink"}>
        {value}
      </Text>
    </View>
  );
}

/**
 * The Business report (B2-Report): a page with a back arrow. This week · This month · Last month · All time; one plain sentence
 * ("In December so far, De-Foodies made ₦65,200 profit. You kept ₦35 of every ₦100 you sold."), the breakdown, where the costs
 * went, the best and slowest day, what sold most (from the words of the sales) and Penny's tip, then "Email me the PDF statement"
 * held at the bottom. The figures are worked out on the phone with the same maths and days the API uses for the PDF, so the two
 * agree and the screen works with no signal. Only the email needs a connection.
 */
export function BusinessReport() {
  const { colour, otherBar } = usePalette();
  const insets = useSafeAreaInsets();
  const lang = useLang();
  const b = businessWords(lang);
  const st = statementWords(lang);
  const w = businessNativeCopy(lang);
  const s = businessScreenCopy(lang);
  const online = useOnline();
  const phone = usePhone();
  const { my } = useAppSide();
  const entries = useBusinessEntries();
  const [choice, setChoice] = useState<ReportChoice>("month");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => new Date());

  const startedOn = my.status === "on" ? my.business.startedOn : "";
  const picked = useMemo(() => reportChoiceRange(choice, startedOn, now), [choice, startedOn, now]);
  const openingCash = my.status === "on" ? my.business.openingCashKobo : null;
  const f = useMemo(() => (entries.data ? reportFigures(entries.data, picked.range, openingCash) : null), [entries.data, picked, openingCash]);
  const items = useMemo(() => (entries.data ? soldMost(entries.data, picked.range) : []), [entries.data, picked]);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/business"));

  const header = (sub: string | null) => (
    <View className="h-14 flex-row items-center gap-1 border-b border-pp-outline bg-pp-surface pl-1 pr-4" style={{ marginTop: 0 }}>
      <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={b.reportBack} className="h-touch w-touch items-center justify-center rounded-full active:bg-pp-sunken" testID="report-back">
        <ChevronLeft size={24} strokeWidth={1.75} color={colour("ink")} />
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text variant="title-md" weight="bold" accessibilityRole="header" numberOfLines={1}>
          {b.reportTitle}
        </Text>
        {sub ? (
          <Text variant="body-sm" className="text-pp-ink-subtle" tabular numberOfLines={1} testID="report-span">
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );

  if (my.status === "paused") return <BusinessPausedScreen />;
  if (my.status !== "on" || !f) {
    return (
      <View className="flex-1 bg-pp-canvas" style={{ paddingTop: insets.top }}>
        {header(null)}
        <View accessible accessibilityRole="progressbar" accessibilityLabel={b.loadingLabel} className="gap-4 p-4" testID="report-loading">
          <Skeleton className="h-12 rounded-pp-md" />
          <Skeleton className="h-16 rounded-pp-md" />
          <Skeleton className="h-60 rounded-pp-lg" />
        </View>
      </View>
    );
  }
  const business = my.business;
  const p = f.period;
  const costsTotal = p.costOfGoodsKobo + p.operatingCostsKobo;
  const costs = [...p.costsByCategory].sort((a, c) => c.amountKobo - a.amountKobo).slice(0, 5);
  const shade = (i: number) => (i < 3 ? colour(SHADES[i]) : otherBar);
  const offline = online === false || phone.sync === "offline";
  const monthName = (m: number) => new Date(2026, m, 1).toLocaleDateString("en-NG", { month: "long" });
  const lead =
    choice === "week"
      ? s.leadWeek(business.name)
      : choice === "month"
        ? s.leadMonthSoFar(monthName(now.getMonth()), business.name)
        : choice === "last"
          ? s.leadMonth(monthName((now.getMonth() + 11) % 12), business.name)
          : s.leadSince(dayWords(picked.range.first), business.name);
  const keep = p.marginPercent !== null && p.marginPercent >= 0 ? formatNaira(p.marginPercent * 100) : null;
  const cogs100 = p.salesKobo > 0 ? Math.round((p.costOfGoodsKobo * 100) / p.salesKobo) : null;

  async function send() {
    if (busy) return;
    if (!picked.body) return setMessage(s.allTimeTooLong);
    setBusy(true);
    setMessage(null);
    try {
      const result = await requestBusinessStatement(picked.body);
      if (result.sent && result.emailedTo) {
        router.push({
          pathname: "/business/statement-sent",
          params: { email: result.emailedTo, days: rangeWords(picked.range), profit: profitWords(p.netProfitKobo, lang), name: business.name },
        });
      } else setMessage(st.empty);
    } catch (error) {
      const known = statementProblem(error);
      setMessage(known ? st[known] : error instanceof ApiProblem && error.offline ? st.needsSignal : friendlyError(error, lang).body);
    } finally {
      setBusy(false);
    }
  }

  const choices: [ReportChoice, string][] = [
    ["week", s.rangeThisWeek],
    ["month", s.rangeThisMonth],
    ["last", s.rangeLastMonth],
    ["all", s.rangeAllTime],
  ];

  return (
    <View className="flex-1 bg-pp-canvas" style={{ paddingTop: insets.top }} testID="biz-report">
      {header(`${business.name} · ${shortSpan(picked.range, now)}`)}
      <ScrollView className="flex-1" contentContainerClassName="gap-4 px-4 pb-6 pt-4">
        <View accessibilityRole="radiogroup" accessibilityLabel={s.reportRangeLabel} className="flex-row gap-1">
          {choices.map(([value, label]) => {
            const on = choice === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  setChoice(value);
                  setMessage(null);
                }}
                className={`h-touch grow items-center justify-center rounded-pp-md border px-1.5 ${on ? "border-pp-selected-border bg-pp-navy" : "border-pp-outline bg-pp-surface active:bg-pp-sunken"}`}
                testID={`report-${value}`}
              >
                <Text variant="label-md" className={on ? "text-pp-on-navy" : "text-pp-ink-muted"} numberOfLines={1}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {f.isEmpty ? (
          <Card className="p-6" testID="report-empty">
            <Text variant="body-md" className="text-center text-pp-ink-muted">
              {b.reportNone}
            </Text>
          </Card>
        ) : (
          <>
            {!f.complete ? (
              <Text variant="body-sm" className="text-pp-ink-muted">
                {b.reportShort}
              </Text>
            ) : null}
            <Text variant="body-md" testID="report-lead">
              {`${lead} `}
              {p.netProfitKobo >= 0 ? (
                <>
                  <Text variant="body-md" weight="bold" className="text-pp-income" tabular>
                    {s.leadProfit(formatNaira(p.netProfitKobo))}
                  </Text>
                  {". "}
                  {keep ? s.leadKeep(keep) : null}
                </>
              ) : (
                <Text variant="body-md" weight="bold" className="text-pp-warning" tabular>
                  {s.leadUnder(formatNaira(-p.netProfitKobo))}
                </Text>
              )}
            </Text>

            <Card className="px-4 py-0" testID="report-rows">
              <Row first label={s.rowSold} value={formatNaira(p.salesKobo)} />
              <Row label={s.rowStockUsed} value={formatNaira(p.costOfGoodsKobo)} />
              <Row label={s.rowRunning} hint={s.rowRunningHint} value={formatNaira(p.operatingCostsKobo)} />
              <Row strong label={s.rowProfit} value={profitWords(p.netProfitKobo, lang)} tone={p.netProfitKobo < 0 ? "warning" : "income"} />
              <Row label={s.rowKeep} value={keep ? s.keepOf(keep) : b.marginNone} />
            </Card>

            {p.costsByCategory.length > 0 ? (
              <View testID="report-costs">
                <Text variant="title-md" accessibilityRole="header" className="mb-2">
                  {s.costsWent}
                </Text>
                <Card className="p-4">
                  <View className="h-3 flex-row gap-0.5 overflow-hidden rounded-full" importantForAccessibility="no-hide-descendants">
                    {costs.map((c, i) => (
                      <View key={c.category} style={{ flex: Math.max(1, c.amountKobo), backgroundColor: shade(i) }} />
                    ))}
                  </View>
                  <View className="mt-3">
                    {costs.map((c, i) => {
                      const pct = costsTotal > 0 ? Math.round((c.amountKobo * 100) / costsTotal) : 0;
                      return (
                        <View key={c.category} accessible accessibilityLabel={`${s.costNames[c.category] ?? s.costNames.OTHER}: ${formatNaira(c.amountKobo)}, ${pct}%`} className="min-h-[30px] flex-row items-center gap-2.5">
                          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: shade(i) }} />
                          <Text variant="body-md" className="flex-1" numberOfLines={1}>
                            {s.costNames[c.category] ?? s.costNames.OTHER}
                          </Text>
                          <Text variant="body-sm" className="text-pp-ink-subtle" tabular>
                            {`${pct}%`}
                          </Text>
                          <Text variant="label-lg" tabular className="w-[84px] text-right">
                            {formatNaira(c.amountKobo)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </Card>
              </View>
            ) : null}

            {p.bestDay ? (
              <View className="flex-row gap-3">
                <Card className="flex-1 px-3.5 py-3" testID="report-best">
                  <Text variant="body-sm" className="text-pp-ink-muted">
                    {s.bestDay}
                  </Text>
                  <Text variant="label-lg" className="mt-0.5">
                    {shortDay(p.bestDay.day)}
                  </Text>
                  <Text variant="label-md" tabular className={`mt-0.5 ${p.bestDay.netProfitKobo < 0 ? "text-pp-warning" : "text-pp-income"}`}>
                    {p.bestDay.netProfitKobo < 0 ? profitWords(p.bestDay.netProfitKobo, lang) : s.dayProfitShort(formatNaira(p.bestDay.netProfitKobo))}
                  </Text>
                </Card>
                {p.worstDay && p.worstDay.day !== p.bestDay.day ? (
                  <Card className="flex-1 px-3.5 py-3" testID="report-slow">
                    <Text variant="body-sm" className="text-pp-ink-muted">
                      {s.slowDay}
                    </Text>
                    <Text variant="label-lg" className="mt-0.5">
                      {shortDay(p.worstDay.day)}
                    </Text>
                    <Text variant="label-md" tabular className={`mt-0.5 ${p.worstDay.netProfitKobo < 0 ? "text-pp-warning" : "text-pp-ink-muted"}`}>
                      {p.worstDay.netProfitKobo < 0 ? profitWords(p.worstDay.netProfitKobo, lang) : s.dayProfitShort(formatNaira(p.worstDay.netProfitKobo))}
                    </Text>
                  </Card>
                ) : (
                  <View className="flex-1" />
                )}
              </View>
            ) : null}

            {items.length > 0 ? (
              <View testID="report-items">
                <Text variant="title-md" accessibilityRole="header" className="mb-2">
                  {s.soldMost}
                </Text>
                <Card className="px-4 py-1">
                  {items.map((it) => (
                    <View key={it.name} className="py-2.5" accessible accessibilityLabel={`${it.name}: ${formatNaira(it.salesKobo)}`}>
                      <View className="flex-row justify-between gap-3">
                        <Text variant="body-md" className="flex-1" numberOfLines={1}>
                          {it.name}
                        </Text>
                        <Text variant="label-lg" tabular>
                          {formatNaira(it.salesKobo)}
                        </Text>
                      </View>
                      <View className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-pp-sunken">
                        <View className="h-1.5 rounded-full bg-pp-hero dark:bg-pp-chart-bar" style={{ width: `${it.percent}%` }} />
                      </View>
                    </View>
                  ))}
                </Card>
                <Text variant="body-sm" className="mt-1.5 text-pp-ink-subtle">
                  {s.soldMostNote}
                </Text>
              </View>
            ) : null}

            {cogs100 !== null && p.costOfGoodsKobo > 0 ? (
              <View className="flex-row items-start gap-3 rounded-pp-lg bg-pp-brand-container px-4 py-3.5" testID="report-tip">
                <PennyMascot width={40} />
                <Text variant="body-md" className="flex-1 text-pp-on-brand-container">
                  <Text variant="body-md" weight="bold" className="text-pp-on-brand-container">
                    {`${s.tipLead} `}
                  </Text>
                  {s.tipStock(formatNaira(cogs100 * 100))}
                </Text>
              </View>
            ) : null}

            {f.allTime ? (
              <Card className="gap-0.5 px-4 py-3">
                <Text variant="label-md" className="text-pp-ink-muted">
                  {b.cashShould}
                </Text>
                <Text variant="amount-md" tabular>
                  {formatNaira(f.allTime.cashEstimateKobo)}
                </Text>
                <Text variant="body-sm" className="text-pp-ink-muted">
                  {b.cashNote}
                </Text>
              </Card>
            ) : null}
          </>
        )}
      </ScrollView>

      <View className="border-t border-pp-outline bg-pp-surface px-4 pt-3" style={{ paddingBottom: insets.bottom + 16 }} testID="report-email">
        {phone.pending > 0 ? (
          <Text variant="body-sm" className="mb-2 text-pp-ink-muted" testID="report-waiting">
            {b.emailQuiet}
          </Text>
        ) : null}
        {offline ? (
          <Text variant="body-sm" className="mb-2 text-pp-ink-muted" testID="report-offline">
            {st.needsSignal}
          </Text>
        ) : null}
        {message ? (
          <Text variant="body-md" className="mb-2 text-pp-warning" accessibilityLiveRegion="polite" testID="report-message">
            {message}
          </Text>
        ) : null}
        <Button label={s.emailStatement} busyLabel={b.emailing} busy={busy} icon={Mail} disabled={offline || f.isEmpty} onPress={() => void send()} testID="report-send" />
        <Text variant="body-sm" className="mt-2 text-pp-ink-subtle">
          {s.emailNote}
        </Text>
      </View>
    </View>
  );
}
