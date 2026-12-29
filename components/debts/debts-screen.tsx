import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { useLang } from "@/components/activity/use-lang";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Plus } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { usePhone } from "@/lib/auth/phone";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { debtsNativeCopy, debtWords } from "@/lib/messages-native/debts-copy";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { formatNaira } from "@/lib/money";
import type { DebtView } from "@/lib/offline-sync/debts";
import { useDebts } from "@/lib/queries/debts";

import { ProgressBar } from "../budgets/progress-bar";
import { AddDebtSheet } from "./add-debt-sheet";
import { dueLabel, groupDebts, isWaiting, needingMoment, pageSummary, paidPercent, shortMoment } from "./debt-view";
import { openClearedMoment } from "./moments";
import { DebtsPage, Initial, TrustLine, WaitingMark } from "./parts";

/**
 * My Debts (P4-Debts, P4-DebtNew): who the person owes and how much is left. Everything comes from the phone's own diary, so it
 * opens at once and works with no signal; a change is saved on the phone first and sent when there is a connection, with a calm
 * "waiting to send" mark until then. PennyPlan only keeps the record: it never pays or contacts anyone.
 *
 * Address: `/debts?add=1` opens the add sheet.
 */
export function DebtsScreen() {
  const lang = useLang();
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const params = useLocalSearchParams<{ add?: string }>();
  const phone = usePhone();
  const debts = useDebts();
  const [adding, setAdding] = useState(params.add === "1");

  // Re-read the diary when the page shows and whenever the sync reports.
  const { refetch } = debts;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  useEffect(() => {
    void refetch();
  }, [phone.pending, phone.sync, refetch]);

  // A debt cleared (here, from a payment elsewhere, or on another phone) gets its moment once.
  useEffect(() => {
    const todo = debts.data ? needingMoment(debts.data) : [];
    if (todo[0]) openClearedMoment(todo[0].debt.id);
  }, [debts.data]);

  const list = useMemo(() => debts.data ?? [], [debts.data]);
  const { open, cleared, forgiven } = useMemo(() => groupDebts(list), [list]);
  const summary = useMemo(() => pageSummary(list), [list]);
  const openDebt = (id: string) => router.push({ pathname: "/debts/[id]", params: { id } });

  let body;
  if (debts.isPending) {
    body = (
      <View accessible accessibilityRole="progressbar" accessibilityLabel={uiCopy(lang).loading} className="gap-3" testID="debts-loading">
        <Skeleton className="h-40 rounded-pp-xl" />
        <Skeleton className="h-24 rounded-pp-lg" />
      </View>
    );
  } else if (debts.isError) {
    body = (
      <Card className="gap-2" testID="debts-problem">
        <Text variant="title-md">{n.readProblemTitle}</Text>
        <Text variant="body-md" className="text-pp-ink-muted">
          {n.readProblemBody}
        </Text>
        <Button label={homeCopy(lang).tryAgain} variant="secondary" onPress={() => void refetch()} testID="debts-retry" />
      </Card>
    );
  } else if (list.length === 0) {
    body = (
      <View className="items-center gap-2 px-4 py-8" testID="debts-empty">
        <Text variant="headline-md" className="text-center">
          {d.emptyTitle}
        </Text>
        <Text variant="body-md" className="text-center text-pp-ink-muted">
          {d.emptyBody}
        </Text>
        <Button label={d.add} icon={Plus} onPress={() => setAdding(true)} className="mt-3" testID="debts-add" />
        <Text variant="body-sm" className="mt-2 text-center text-pp-ink-subtle">
          {d.recordOnly}
        </Text>
      </View>
    );
  } else {
    body = (
      <>
        {open.length > 0 ? (
          <View accessible accessibilityLabel={d.summaryAria(formatNaira(summary.owedKobo), formatNaira(summary.paidKobo), formatNaira(summary.remainingKobo))} className="gap-3 rounded-pp-xl bg-pp-hero p-5 dark:border dark:border-pp-outline" testID="debts-summary">
            <Text variant="overline" className="text-pp-brand-on-dark">
              {n.leftToPay}
            </Text>
            <Text variant="amount-hero" className="text-pp-on-hero">
              {formatNaira(summary.remainingKobo)}
            </Text>
            <View className="flex-row gap-3">
              <Stat label={d.owed} value={formatNaira(summary.owedKobo)} />
              <Stat label={d.paid} value={formatNaira(summary.paidKobo)} />
              <Stat label={n.peopleLabel} value={n.stillToClear(summary.openCount)} />
            </View>
          </View>
        ) : (
          <Card variant="tip">
            <Text variant="body-md" className="text-center text-pp-on-brand-container">
              {d.allCleared}
            </Text>
          </Card>
        )}

        <View className="min-h-touch flex-row items-center justify-between gap-3">
          <Text variant="title-md" accessibilityRole="header">
            {d.openTitle}
          </Text>
          <Button label={d.add} variant="tonal" icon={Plus} fullWidth={false} onPress={() => setAdding(true)} testID="debts-add" />
        </View>
        {open.map((v) => (
          <OpenRow key={v.debt.id} view={v} lang={lang} onPress={() => openDebt(v.debt.id)} />
        ))}

        {cleared.length > 0 ? <ClosedGroup title={d.clearedTitle} views={cleared} lang={lang} onOpen={openDebt} /> : null}
        {forgiven.length > 0 ? <ClosedGroup title={d.forgivenTitle} views={forgiven} lang={lang} onOpen={openDebt} /> : null}
        <TrustLine text={d.announcePrivate} />
      </>
    );
  }

  return (
    <DebtsPage title={d.title} lang={lang} testID="debts-screen">
      {body}
      <AddDebtSheet open={adding} views={list} lang={lang} onClose={() => setAdding(false)} />
    </DebtsPage>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-w-0 flex-1">
      <Text variant="label-sm" className="text-pp-on-hero opacity-80">
        {label}
      </Text>
      <Text variant="body-md" weight="semibold" className="text-pp-on-hero" tabular>
        {value}
      </Text>
    </View>
  );
}

/** One person still to clear: name, when it is due, what is left of what, a bar and how far through. Tap for the history. */
function OpenRow({ view, lang, onPress }: { view: DebtView; lang: Lang; onPress: () => void }) {
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const { debt, figures } = view;
  const left = formatNaira(figures.remainingKobo);
  const total = formatNaira(figures.totalKobo);
  const percent = paidPercent(figures.paidKobo, figures.totalKobo);
  const due = dueLabel(debt.dueOn, d, n);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={d.rowAria(debt.personName, left, total)} onPress={onPress} className="gap-2 rounded-pp-lg border border-pp-outline bg-pp-surface p-4 active:bg-pp-sunken" testID={`debt-row-${debt.id}`}>
      <View className="flex-row items-center gap-3">
        <Initial name={debt.personName} />
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center gap-1.5">
            <Text variant="body-md" weight="semibold" numberOfLines={1} className="shrink">
              {debt.personName}
            </Text>
            {isWaiting(view) ? <WaitingMark lang={lang} testID={`debt-waiting-${debt.id}`} /> : null}
          </View>
          {due ? (
            <Text variant="body-sm" className="text-pp-ink-muted" tabular>
              {due}
            </Text>
          ) : null}
        </View>
        <View className="items-end">
          <Text variant="body-md" weight="semibold" tabular>
            {d.payHint(left)}
          </Text>
          <Text variant="body-sm" className="text-pp-ink-subtle" tabular>
            {n.ofTotalShort(total)}
          </Text>
        </View>
      </View>
      <ProgressBar percent={percent} label={d.progressLabel(percent)} />
      <Text variant="body-sm" className="text-pp-ink-muted" tabular>
        {d.progressLabel(percent)}
      </Text>
    </Pressable>
  );
}

/** Cleared or forgiven: a quiet one-line summary each. */
function ClosedGroup({ title, views, lang, onOpen }: { title: string; views: DebtView[]; lang: Lang; onOpen: (id: string) => void }) {
  const n = debtsNativeCopy(lang);
  return (
    <View className="gap-2">
      <Text variant="title-md" accessibilityRole="header">
        {title}
      </Text>
      <Card variant="list">
        {views.map((v, i) => {
          const paid = formatNaira(v.figures.paidKobo);
          const line = v.figures.status === "FORGIVEN" ? n.forgivenLine(paid) : v.figures.clearedAt ? n.clearedLine(shortMoment(v.figures.clearedAt, n), paid) : n.paidOnly(paid);
          return (
            <Pressable key={v.debt.id} accessibilityRole="button" accessibilityLabel={`${v.debt.personName}, ${line}`} onPress={() => onOpen(v.debt.id)} className={`min-h-14 flex-row items-center gap-3 px-3.5 py-2.5 active:bg-pp-sunken ${i > 0 ? "border-t border-pp-outline" : ""}`} testID={`debt-row-${v.debt.id}`}>
              <Initial name={v.debt.personName} />
              <View className="min-w-0 flex-1">
                <Text variant="body-md" weight="semibold" numberOfLines={1}>
                  {v.debt.personName}
                </Text>
                <Text variant="body-sm" className="text-pp-ink-muted" tabular>
                  {line}
                </Text>
              </View>
              {isWaiting(v) ? <WaitingMark lang={lang} testID={`debt-waiting-${v.debt.id}`} /> : null}
            </Pressable>
          );
        })}
      </Card>
    </View>
  );
}
