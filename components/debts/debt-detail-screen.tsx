import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { useLang } from "@/components/activity/use-lang";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { usePhone } from "@/lib/auth/phone";
import { homeCopy } from "@/lib/messages/copy";
import { debtsNativeCopy, debtWords } from "@/lib/messages-native/debts-copy";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { formatNaira } from "@/lib/money";
import { useAccountNames } from "@/lib/queries/activity";
import { reopen, useDebt } from "@/lib/queries/debts";
import { keys } from "@/lib/query/keys";

import { ProgressBar } from "../budgets/progress-bar";
import { BorrowMoreSheet, DeleteSheet, EditDebtSheet, ForgiveSheet, MoreSheet, type DebtSheetKind } from "./change-sheets";
import { dueLabel, historyRows, isWaiting, paidPercent } from "./debt-view";
import { EllipsisVertical } from "./icons";
import { PaySheet } from "./pay-sheet";
import { debtProblemText } from "./problems";
import { DebtsPage, goBack, TrustLine, WaitingMark } from "./parts";

/**
 * One debt (P4-DebtDetail): what is left of what, how far through, when it is due, the note, and the history (payments and
 * "borrowed more", newest first). "Record a payment" sits at the bottom; Edit, Borrowed more, Forgive / Reopen and Delete are under
 * the ⋮. Read from the phone, so it works with no signal. A payment in the history opens in Activity, where it can be changed.
 *
 * Address: `/debts/<id>?pay=1` opens "Record a payment" at once (for the Add sheet's "Paying back a debt?").
 */
export function DebtDetailScreen() {
  const lang = useLang();
  const copy = homeCopy(lang);
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const toast = useToast();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id: string; pay?: string }>();
  const id = params.id ?? "";
  const phone = usePhone();
  const detail = useDebt(id);
  const channels = useAccountNames();
  const [sheet, setSheet] = useState<DebtSheetKind | null>(params.pay === "1" ? "pay" : null);

  const { refetch } = detail;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  useEffect(() => {
    void refetch();
  }, [phone.pending, phone.sync, refetch]);

  const view = detail.data?.view ?? null;
  const rows = useMemo(() => (detail.data ? historyRows(detail.data.view, detail.data.payments, n) : []), [detail.data, n]);

  async function doReopen() {
    if (!view) return;
    setSheet(null);
    try {
      await reopen(view.debt.id);
      void queryClient.invalidateQueries({ queryKey: keys.derived });
      toast.show({ message: d.reopened });
    } catch (error) {
      toast.show({ message: debtProblemText(error, d, n, copy) });
    }
  }

  if (detail.isPending) {
    return (
      <DebtsPage title={d.title} lang={lang} testID="debt-detail">
        <View accessible accessibilityRole="progressbar" accessibilityLabel={uiCopy(lang).loading} className="gap-3" testID="debt-detail-loading">
          <Skeleton className="h-40 rounded-pp-lg" />
          <Skeleton className="h-32 rounded-pp-lg" />
        </View>
      </DebtsPage>
    );
  }

  if (detail.isError) {
    return (
      <DebtsPage title={d.title} lang={lang} testID="debt-detail">
        <Card className="gap-2" testID="debt-detail-problem">
          <Text variant="title-md">{n.readProblemTitle}</Text>
          <Text variant="body-md" className="text-pp-ink-muted">
            {n.readProblemBody}
          </Text>
          <Button label={copy.tryAgain} variant="secondary" onPress={() => void refetch()} />
        </Card>
      </DebtsPage>
    );
  }

  if (!view) {
    // Deleted here or on another phone: say so calmly, with one way back.
    return (
      <DebtsPage title={d.title} lang={lang} testID="debt-detail">
        <Card className="gap-3" testID="debt-detail-gone">
          <Text variant="body-md">{d.problems.gone}</Text>
          <Button label={n.backToDebts} variant="secondary" onPress={() => router.replace("/debts")} />
        </Card>
      </DebtsPage>
    );
  }

  const { debt, figures } = view;
  const open = figures.status === "OPEN";
  const percent = paidPercent(figures.paidKobo, figures.totalKobo);
  const due = open ? dueLabel(debt.dueOn, d, n) : null;

  return (
    <DebtsPage
      title={debt.personName}
      lang={lang}
      testID="debt-detail"
      action={{ icon: EllipsisVertical, label: n.moreOptions, onPress: () => setSheet("more"), testID: "debt-more" }}
      footer={open ? <Button label={n.recordPayment} onPress={() => setSheet("pay")} testID="debt-record-payment" /> : undefined}
    >
      <Card className="gap-2" testID="debt-card">
        <View className="flex-row items-center justify-between">
          <Text variant="body-sm" className="text-pp-ink-muted">
            {open ? n.leftToPay : figures.status === "FORGIVEN" ? d.forgivenTitle : d.clearedTitle}
          </Text>
          {isWaiting(view) ? <WaitingMark lang={lang} /> : null}
        </View>
        <View className="flex-row flex-wrap items-baseline gap-x-2">
          <Text variant="amount-hero" testID="debt-left">
            {formatNaira(figures.remainingKobo)}
          </Text>
          <Text variant="body-md" className="text-pp-ink-subtle" tabular>
            {d.ofTotal(formatNaira(figures.totalKobo))}
          </Text>
        </View>
        <ProgressBar percent={percent} label={d.progressLabel(percent)} />
        <View className="flex-row flex-wrap justify-between gap-x-3">
          <Text variant="body-sm" className="text-pp-ink-muted" tabular>
            {n.paidLine(percent, formatNaira(figures.paidKobo))}
          </Text>
          {due ? (
            <Text variant="body-sm" className="text-pp-ink-muted" tabular>
              {due}
            </Text>
          ) : null}
        </View>
        {figures.overpaidKobo > 0 ? (
          <Text variant="body-sm" className="text-pp-ink-muted" tabular>
            {d.overpaidNote(formatNaira(figures.overpaidKobo))}
          </Text>
        ) : null}
        {debt.note ? (
          <Text variant="body-md" className="mt-1 border-t border-pp-outline pt-3 text-pp-ink-muted">
            {n.noteLine(debt.note)}
          </Text>
        ) : null}
      </Card>

      <View className="gap-2">
        <Text variant="title-md" accessibilityRole="header">
          {d.historyTitle}
        </Text>
        <Card variant="list" testID="debt-history">
          {rows.map((row, i) => {
            const paid = row.kind === "paid";
            const title = paid ? n.historyPaid : d.borrowedMore;
            const sub = n.historySub(row.date, paid ? channels.nameOf(row.channelId) : null);
            const inner = (
              <>
                <View className="min-w-0 flex-1">
                  <Text variant="body-md" weight="semibold">
                    {title}
                  </Text>
                  <Text variant="body-sm" className="text-pp-ink-muted" tabular>
                    {sub}
                  </Text>
                </View>
                {!row.synced ? <WaitingMark lang={lang} testID={`history-waiting-${row.id}`} /> : null}
                <Text variant="body-md" weight="semibold" tabular>
                  {formatNaira(row.amountKobo)}
                </Text>
              </>
            );
            const rowClass = `min-h-14 flex-row items-center gap-3 px-3.5 py-2.5 ${i > 0 ? "border-t border-pp-outline" : ""}`;
            return paid ? (
              <Pressable key={row.key} accessibilityRole="button" accessibilityLabel={`${d.openPayment}: ${title}, ${sub}, ${formatNaira(row.amountKobo)}`} onPress={() => router.push({ pathname: "/activity", params: { entry: row.id } })} className={`${rowClass} active:bg-pp-sunken`} testID={`history-${row.id}`}>
                {inner}
              </Pressable>
            ) : (
              <View key={row.key} className={rowClass} testID={`history-${row.id}`}>
                {inner}
              </View>
            );
          })}
          <View className={`min-h-14 flex-row items-center gap-3 px-3.5 py-2.5 ${rows.length > 0 ? "border-t border-pp-outline" : ""}`}>
            <Text variant="body-md" weight="semibold" className="flex-1">
              {n.historyBorrowed}
            </Text>
            <Text variant="body-md" weight="semibold" tabular>
              {formatNaira(debt.initialKobo)}
            </Text>
          </View>
        </Card>
        {detail.data?.payments.length === 0 ? (
          <Text variant="body-sm" className="text-pp-ink-muted">
            {d.noPayments}
          </Text>
        ) : null}
      </View>

      <TrustLine text={n.detailFooter} />

      <MoreSheet open={sheet === "more"} view={view} lang={lang} onClose={() => setSheet(null)} onPick={setSheet} onReopen={() => void doReopen()} />
      <EditDebtSheet open={sheet === "edit"} view={view} lang={lang} onClose={() => setSheet(null)} />
      <BorrowMoreSheet open={sheet === "borrow"} view={view} lang={lang} onClose={() => setSheet(null)} />
      <ForgiveSheet open={sheet === "forgive"} view={view} lang={lang} onClose={() => setSheet(null)} />
      <DeleteSheet open={sheet === "delete"} view={view} lang={lang} onClose={() => setSheet(null)} onDeleted={goBack} />
      {open ? <PaySheet open={sheet === "pay"} view={view} lang={lang} onClose={() => setSheet(null)} /> : null}
    </DebtsPage>
  );
}

