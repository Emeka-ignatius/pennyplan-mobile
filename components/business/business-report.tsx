import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";

import { useLang, useOnline } from "@/components/home/hooks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FileText } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { usePhone } from "@/lib/auth/phone";
import { friendlyError } from "@/lib/messages/messages";
import { businessNativeCopy, businessWords, statementWords } from "@/lib/messages-native/business-copy";
import { formatNaira } from "@/lib/money";
import { requestBusinessStatement, useBusinessEntries } from "@/lib/queries/business";
import { ApiProblem } from "@/lib/query/api";

import { categoryName, dayWords, readDay, rangeWords, reportFigures, reportRange, statementProblem, statementRequest, type StatementChoice } from "./business-logic";
import { profitWords } from "./home-parts";
import { BusinessPausedScreen } from "./business-paused";
import { useAppSide } from "./use-app-side";

function Row({ label, hint, value, strong = false, divided = true }: { label: string; hint?: string; value: string; strong?: boolean; divided?: boolean }) {
  return (
    <View className={`flex-row items-baseline justify-between gap-3 py-3 ${divided ? "border-t border-pp-outline" : ""}`}>
      <View className="min-w-0 flex-1">
        <Text variant="body-md" weight={strong ? "semibold" : "regular"}>
          {label}
        </Text>
        {hint ? (
          <Text variant="body-sm" className="text-pp-ink-muted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Text variant="amount-md" weight={strong ? "bold" : "semibold"} tabular>
        {value}
      </Text>
    </View>
  );
}

/**
 * The Business report (B2-Report; the web's `BusinessReport`, SPEC_BUSINESS sections 6, 9 and 10): pick the days, see the whole
 * breakdown, and have the PDF emailed (POST /v1/business/statements; there is no download on the phone). The figures are worked out
 * on the phone with the same maths and the same days the API uses for the PDF, so the two agree and the screen works with no signal.
 * Only the email needs a connection.
 */
export function BusinessReport() {
  const lang = useLang();
  const b = businessWords(lang);
  const s = statementWords(lang);
  const w = businessNativeCopy(lang);
  const online = useOnline();
  const phone = usePhone();
  const { my } = useAppSide();
  const entries = useBusinessEntries();
  const [choice, setChoice] = useState<StatementChoice>("THIS_MONTH");
  const [fromText, setFromText] = useState("");
  const [toText, setToText] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const from = readDay(fromText) ?? "";
  const to = readDay(toText) ?? "";
  const days = useMemo(() => reportRange(choice, from, to), [choice, from, to]);
  const openingCash = my.status === "on" ? my.business.openingCashKobo : null;
  const f = useMemo(() => ("range" in days && entries.data ? reportFigures(entries.data, days.range, openingCash) : null), [days, entries.data, openingCash]);

  if (my.status === "paused") return <BusinessPausedScreen />;
  if (my.status !== "on" || !entries.data) {
    return (
      <View accessible accessibilityRole="progressbar" accessibilityLabel={b.loadingLabel} className="gap-4 p-4" testID="report-loading">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-12 rounded-pp-md" />
        <Skeleton className="h-40 rounded-pp-xl" />
      </View>
    );
  }
  const business = my.business;

  const choices: [StatementChoice, string][] = [
    ["THIS_WEEK", s.thisWeek],
    ["LAST_WEEK", s.lastWeek],
    ["THIS_MONTH", s.thisMonth],
    ["LAST_MONTH", s.lastMonth],
    ["CUSTOM", s.custom],
  ];
  const problem = "problem" in days ? (days.problem === "futureStart" ? b.futureStart : s[days.problem]) : null;
  const asking = "problem" in days && days.problem === "pickDates";
  const offline = online === false || phone.sync === "offline";

  async function send() {
    if (busy || !("range" in days)) return;
    const request = statementRequest(choice, from, to);
    if ("problem" in request) return setMessage(s[request.problem]);
    setBusy(true);
    setMessage(null);
    try {
      const result = await requestBusinessStatement(request.body);
      if (result.sent && result.emailedTo) {
        router.push({
          pathname: "/business/statement-sent",
          params: { email: result.emailedTo, days: rangeWords(days.range), profit: f ? profitWords(f.period.netProfitKobo, lang) : "", name: business.name },
        });
      } else setMessage(s.empty);
    } catch (error) {
      const known = statementProblem(error);
      setMessage(known ? s[known] : error instanceof ApiProblem && error.offline ? s.needsSignal : friendlyError(error, lang).body);
    } finally {
      setBusy(false);
    }
  }

  const p = f?.period;
  const costsTotal = p ? p.costOfGoodsKobo + p.operatingCostsKobo : 0;

  return (
    <ScrollView className="flex-1 bg-pp-canvas" contentContainerClassName="gap-4 px-4 pb-8 pt-4" keyboardShouldPersistTaps="handled" testID="biz-report">
      <View>
        <Text variant="headline-md" accessibilityRole="header">
          {b.reportTitle}
        </Text>
        <Text variant="body-sm" className="text-pp-ink-muted" tabular testID="report-span">
          {"range" in days ? `${business.name} · ${rangeWords(days.range)}` : business.name}
        </Text>
      </View>

      <View className="gap-2">
        <Text variant="label-md" accessibilityRole="header">
          {s.periodLabel}
        </Text>
        <View className="flex-row flex-wrap gap-2" accessibilityLabel={s.periodLabel}>
          {choices.map(([value, label]) => (
            <Chip
              key={value}
              label={label}
              selected={choice === value}
              onPress={() => {
                setChoice(value);
                setMessage(null);
              }}
              testID={`report-${value}`}
            />
          ))}
        </View>
        {choice === "CUSTOM" ? (
          <View className="flex-row gap-3">
            <View className="flex-1">
              <TextField label={s.from} value={fromText} onChangeText={setFromText} placeholder="1/12/2026" helper={from ? dayWords(from) : w.dayLabelHint} keyboardType="numbers-and-punctuation" testID="report-from" />
            </View>
            <View className="flex-1">
              <TextField label={s.to} value={toText} onChangeText={setToText} placeholder="26/12/2026" helper={to ? dayWords(to) : undefined} keyboardType="numbers-and-punctuation" testID="report-to" />
            </View>
          </View>
        ) : null}
        {problem ? (
          <Text variant="body-sm" className={asking ? "text-pp-ink-muted" : "text-pp-warning"} accessibilityLiveRegion="polite" testID="report-problem">
            {problem}
          </Text>
        ) : null}
      </View>

      {f && p ? (
        f.isEmpty ? (
          <View className="rounded-pp-lg border border-dashed border-pp-outline-strong p-6" testID="report-empty">
            <Text variant="body-md" className="text-center text-pp-ink-muted">
              {b.reportNone}
            </Text>
          </View>
        ) : (
          <>
            {!f.complete ? (
              <Text variant="body-sm" className="text-pp-ink-muted">
                {b.reportShort}
              </Text>
            ) : null}
            <Card variant="hero" testID="report-net">
              <Text variant="overline" className="uppercase text-pp-on-hero">
                {b.rowNet}
              </Text>
              <Text variant={p.netProfitKobo < 0 ? "headline-md" : "amount-hero"} className="mt-1 text-pp-on-hero" tabular testID="report-net-amount">
                {profitWords(p.netProfitKobo, lang)}
              </Text>
            </Card>
            <Card className="py-0">
              <Row label={b.rowSales} value={formatNaira(p.salesKobo)} divided={false} />
              <Row label={b.rowCostOfGoods} hint={b.rowCostOfGoodsHint} value={formatNaira(p.costOfGoodsKobo)} />
              <Row label={b.rowGross} hint={b.rowGrossHint} value={formatNaira(p.grossProfitKobo)} />
              <Row label={b.rowRunning} hint={b.rowRunningHint} value={formatNaira(p.operatingCostsKobo)} />
              <Row label={b.rowNet} value={profitWords(p.netProfitKobo, lang)} strong />
              <Row label={b.rowMargin} value={p.marginPercent === null ? b.marginNone : `${p.marginPercent}%`} />
              <Row label={b.rowCapital} value={formatNaira(p.capitalInKobo)} />
              <Row label={b.rowTakenOut} value={formatNaira(p.withdrawalsKobo)} />
              {p.bestDay ? <Row label={b.bestDay} hint={dayWords(p.bestDay.day)} value={profitWords(p.bestDay.netProfitKobo, lang)} /> : null}
              {p.worstDay && p.worstDay.day !== p.bestDay?.day ? <Row label={b.lowestDay} hint={dayWords(p.worstDay.day)} value={profitWords(p.worstDay.netProfitKobo, lang)} /> : null}
            </Card>
            {p.costsByCategory.length > 0 ? (
              <View className="gap-2" testID="report-costs">
                <Text variant="title-md" accessibilityRole="header">
                  {b.costsTitle}
                </Text>
                <Card className="gap-3">
                  {p.costsByCategory.map((c) => {
                    const pct = costsTotal > 0 ? Math.round((c.amountKobo * 100) / costsTotal) : 0;
                    return (
                      <View key={c.category} accessible accessibilityLabel={`${categoryName(b, c.category)}: ${formatNaira(c.amountKobo)}, ${pct}%`}>
                        <View className="flex-row justify-between gap-2">
                          <Text variant="body-md">{categoryName(b, c.category)}</Text>
                          <Text variant="body-md" tabular>
                            {`${pct}% · ${formatNaira(c.amountKobo)}`}
                          </Text>
                        </View>
                        <View className="mt-1 h-1.5 overflow-hidden rounded-full bg-pp-sunken">
                          <View className="h-1.5 rounded-full bg-pp-hero dark:bg-pp-chart-bar" style={{ width: `${pct}%` }} />
                        </View>
                      </View>
                    );
                  })}
                </Card>
              </View>
            ) : null}
            {f.allTime ? (
              <Card className="gap-0.5">
                <Text variant="overline" className="uppercase text-pp-ink-muted">
                  {b.rightNow}
                </Text>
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
        )
      ) : null}

      <View className="gap-2" testID="report-email">
        {phone.pending > 0 ? (
          <Text variant="body-sm" className="text-pp-ink-muted" testID="report-waiting">
            {b.emailQuiet}
          </Text>
        ) : null}
        {offline ? (
          <Text variant="body-sm" className="text-pp-ink-muted" testID="report-offline">
            {s.needsSignal}
          </Text>
        ) : null}
        {message ? (
          <Text variant="body-md" className="text-pp-warning" accessibilityLiveRegion="polite" testID="report-message">
            {message}
          </Text>
        ) : null}
        <Button label={b.emailPdf} busyLabel={b.emailing} busy={busy} icon={FileText} disabled={offline || !("range" in days)} onPress={() => void send()} testID="report-send" />
        <Text variant="body-sm" className="text-pp-ink-muted">
          {b.emailNote}
        </Text>
      </View>
    </ScrollView>
  );
}
