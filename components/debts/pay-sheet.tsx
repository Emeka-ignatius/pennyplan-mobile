import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { AmountKeypad } from "@/components/pp/amount-keypad";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { digitsToKobo, koboToDigits, pressKey, type KeypadKey } from "@/lib/keypad";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { debtsNativeCopy, debtWords } from "@/lib/messages-native/debts-copy";
import { formatNaira } from "@/lib/money";
import { overpaidBy, type DebtView } from "@/lib/offline-sync/debts";
import { useAccountNames } from "@/lib/queries/activity";
import { payDebt, undoPayment } from "@/lib/queries/debts";
import { keys } from "@/lib/query/keys";

import { ProgressBar } from "../budgets/progress-bar";
import { paidPercent } from "./debt-view";
import { openClearedMoment } from "./moments";
import { debtProblemText } from "./problems";

interface Draft {
  digits: string;
  accountId: string | null;
}

/**
 * Record a payment (P4-DebtPay): the amount keypad, "Pay all", where it was paid from, and what is left after it. It is ONE
 * ordinary entry that carries the debt's id (saved on the phone with its own id, then queued), so safe-to-spend and the debt drop
 * together, and Undo is the ordinary entry delete. More than what is left asks once; a payment really made is never refused.
 * When it clears the debt, the cleared moment opens.
 */
export function PaySheet({ open, view, lang, onClose }: { open: boolean; view: DebtView; lang: Lang; onClose: () => void }) {
  const copy = homeCopy(lang);
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const toast = useToast();
  const queryClient = useQueryClient();
  const channels = useAccountNames();
  const { debt, figures } = view;
  const [draft, setDraft, clearDraft] = useSheetDraft<Draft>(`debt:pay:${debt.id}`, { digits: "", accountId: null });
  const [step, setStep] = useState<"form" | "overpay">("form");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const kobo = digitsToKobo(draft.digits);
  const left = formatNaira(figures.remainingKobo);
  const leftAfter = Math.max(0, figures.remainingKobo - (kobo ?? 0));
  const percentAfter = paidPercent(figures.paidKobo + (kobo ?? 0), figures.totalKobo);
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.derived });

  const close = () => {
    setStep("form");
    onClose();
  };

  async function save(amountKobo: number) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const entry = await payDebt(debt.id, { amountKobo, accountId: draft.accountId });
      const after = Math.max(0, figures.remainingKobo - amountKobo);
      clearDraft();
      close();
      void refresh();
      toast.show({
        message: after === 0 ? d.paymentSavedCleared(debt.personName) : d.paymentSaved(debt.personName, formatNaira(after)),
        action: {
          label: copy.undo,
          onPress: () => {
            undoPayment(entry.id)
              .then(refresh)
              .catch(() => toast.show({ message: n.undoProblem }));
          },
        },
      });
      if (after === 0) openClearedMoment(debt.id);
    } catch (error) {
      setStep("form");
      setProblem(debtProblemText(error, d, n, copy));
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    if (kobo === null) return;
    // More than what is left: ask once. Never silently save the extra, and never silently cut it down.
    if (overpaidBy(figures.remainingKobo, kobo) > 0) return setStep("overpay");
    void save(kobo);
  }

  const press = (key: KeypadKey) => setDraft((x) => ({ ...x, digits: pressKey(x.digits, key) }));

  return (
    <Sheet open={open} onClose={close} title={d.payTitle(debt.personName)} lang={lang} testID="debt-pay-sheet">
      {step === "overpay" && kobo !== null ? (
        <View className="gap-3 pb-2">
          <Text variant="body-md" tabular>
            {d.overpay(left)}
          </Text>
          <Button label={d.overpayRecordLeft(left)} busy={busy} busyLabel={copy.saving} onPress={() => void save(figures.remainingKobo)} testID="debt-overpay-left" />
          <Button label={d.overpayRecordAll(formatNaira(kobo))} variant="secondary" disabled={busy} onPress={() => void save(kobo)} testID="debt-overpay-all" />
          <Button label={d.back} variant="ghost" disabled={busy} onPress={() => setStep("form")} />
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-3 pb-2" testID="debt-pay-form">
          <Text variant="body-md" className="text-pp-ink-muted" tabular>
            {d.rowLeft(left, formatNaira(figures.totalKobo))}
          </Text>
          <Chip label={d.payAll(left)} onPress={() => setDraft((x) => ({ ...x, digits: koboToDigits(figures.remainingKobo) }))} className="self-start" testID="debt-pay-all" />
          {channels.list.length > 0 ? (
            <View className="gap-2">
              <Text variant="label-md">{n.paidFrom}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 py-1.5" accessibilityLabel={n.paidFrom}>
                {channels.list.map((c) => (
                  <Chip key={c.id} label={c.name} selected={draft.accountId === c.id} onPress={() => setDraft((x) => ({ ...x, accountId: x.accountId === c.id ? null : c.id }))} testID={`debt-pay-from-${c.id}`} />
                ))}
              </ScrollView>
            </View>
          ) : null}
          <View className="gap-2 rounded-pp-md bg-pp-sunken p-3">
            <View className="flex-row items-center justify-between">
              <Text variant="body-sm" className="text-pp-ink-muted">
                {n.leftAfter}
              </Text>
              <Text variant="body-md" weight="bold" className={leftAfter === 0 && kobo !== null ? "text-pp-income" : "text-pp-ink"} accessibilityLiveRegion="polite" tabular testID="debt-left-after">
                {leftAfter === 0 && kobo !== null ? n.allClearedShort : formatNaira(leftAfter)}
              </Text>
            </View>
            <ProgressBar percent={percentAfter} label={d.progressLabel(percentAfter)} />
          </View>
          <AmountKeypad digits={draft.digits} onPress={press} lang={lang} />
          {problem ? (
            <View accessibilityRole="alert" className="rounded-pp-md bg-pp-warning-container p-3" testID="debt-pay-problem">
              <Text variant="body-sm">{problem}</Text>
            </View>
          ) : null}
          <Button label={d.savePayment} busy={busy} busyLabel={copy.saving} disabled={kobo === null} onPress={submit} testID="debt-pay-save" />
          <Text variant="body-sm" className="text-center text-pp-ink-subtle">
            {d.recordOnly}
          </Text>
        </ScrollView>
      )}
    </Sheet>
  );
}
