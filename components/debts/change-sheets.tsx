import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { AmountKeypad } from "@/components/pp/amount-keypad";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListRow } from "@/components/ui/list-row";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { digitsToKobo, koboToDigits, pressKey, type KeypadKey } from "@/lib/keypad";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { debtsNativeCopy, debtWords } from "@/lib/messages-native/debts-copy";
import { formatNaira } from "@/lib/money";
import { DebtInputError, type DebtView } from "@/lib/offline-sync/debts";
import { addToDebt, changeDebt, forgive, removeDebt, takeBackIncrease } from "@/lib/queries/debts";
import { keys } from "@/lib/query/keys";

import { dueFromChoice, shortDay, type DueChoice } from "./debt-view";
import { DueChips, type DueValue } from "./due-chips";
import { debtProblemText } from "./problems";

/**
 * The changes a debt's page offers (P4-DebtDetail "More options"): Edit, Borrowed more, Mark as forgiven / Reopen, Delete. Each is
 * a small sheet, saved on the phone first and queued (lib/queries/debts.ts). Typed words and amounts are kept as drafts and on any
 * problem; nothing is a dead end.
 */

export type DebtSheetKind = "more" | "edit" | "borrow" | "forgive" | "delete" | "pay";

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: keys.derived });
}

function ProblemBox({ text, testID }: { text: string | null; testID: string }) {
  if (!text) return null;
  return (
    <View accessibilityRole="alert" className="rounded-pp-md bg-pp-warning-container p-3" testID={testID}>
      <Text variant="body-sm">{text}</Text>
    </View>
  );
}

/** The list of changes, opened by the ⋮ in the page header. */
export function MoreSheet({ open, view, lang, onClose, onPick, onReopen }: { open: boolean; view: DebtView; lang: Lang; onClose: () => void; onPick: (kind: DebtSheetKind) => void; onReopen: () => void }) {
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const forgiven = view.figures.status === "FORGIVEN";
  return (
    <Sheet open={open} onClose={onClose} title={n.moreSheetTitle} lang={lang} testID="debt-more-sheet">
      <Card variant="list" className="mb-2">
        <ListRow title={d.edit} onPress={() => onPick("edit")} testID="debt-more-edit" />
        <ListRow title={d.borrowedMore} divided onPress={() => onPick("borrow")} testID="debt-more-borrow" />
        {forgiven ? <ListRow title={d.reopen} divided onPress={onReopen} testID="debt-more-reopen" /> : <ListRow title={d.forgive} divided onPress={() => onPick("forgive")} testID="debt-more-forgive" />}
        <ListRow title={d.deleteDebt} divided destructive onPress={() => onPick("delete")} testID="debt-more-delete" />
      </Card>
    </Sheet>
  );
}

interface EditDraft {
  name: string;
  digits: string;
  due: DueValue;
  note: string;
}

/** Change who, how much was first borrowed, when it should be cleared, and the note. */
export function EditDebtSheet({ open, view, lang, onClose }: { open: boolean; view: DebtView; lang: Lang; onClose: () => void }) {
  const copy = homeCopy(lang);
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const toast = useToast();
  const refresh = useRefresh();
  const { debt } = view;
  const [draft, setDraft, clearDraft] = useSheetDraft<EditDraft>(`debt:edit:${debt.id}`, () => ({ name: debt.personName, digits: koboToDigits(debt.initialKobo), due: debt.dueOn ? "keep" : "none", note: debt.note ?? "" }));
  const [busy, setBusy] = useState(false);
  const [nameProblem, setNameProblem] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const kobo = digitsToKobo(draft.digits);

  async function save() {
    if (busy || kobo === null) return;
    setBusy(true);
    setNameProblem(null);
    setProblem(null);
    try {
      const dueOn = draft.due === "keep" ? debt.dueOn : dueFromChoice(draft.due as DueChoice);
      await changeDebt(debt.id, { personName: draft.name, initialKobo: kobo, dueOn, note: draft.note });
      clearDraft();
      onClose();
      void refresh();
      toast.show({ message: copy.savedOnPhone });
    } catch (error) {
      const text = debtProblemText(error, d, n, copy);
      if (error instanceof DebtInputError && error.problem === "name") setNameProblem(text);
      else setProblem(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={d.editTitle} lang={lang} testID="debt-edit-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 pb-2">
        <TextField label={d.who} value={draft.name} onChangeText={(name) => setDraft((x) => ({ ...x, name }))} maxLength={40} autoComplete="off" problem={nameProblem} testID="debt-edit-who" />
        <View className="gap-1">
          <Text variant="label-md">{d.howMuch}</Text>
          <AmountKeypad digits={draft.digits} onPress={(key: KeypadKey) => setDraft((x) => ({ ...x, digits: pressKey(x.digits, key) }))} lang={lang} />
        </View>
        <DueChips label={d.dueDate} value={draft.due} onChange={(due) => setDraft((x) => ({ ...x, due }))} keepLabel={debt.dueOn ? d.dueOn(shortDay(debt.dueOn, n)) : null} lang={lang} />
        <TextField label={d.noteLabel} value={draft.note} onChangeText={(note) => setDraft((x) => ({ ...x, note }))} placeholder={n.notePlaceholder} maxLength={200} testID="debt-edit-note" />
        <ProblemBox text={problem} testID="debt-edit-problem" />
        <Button label={copy.save} busy={busy} busyLabel={copy.saving} disabled={kobo === null} onPress={() => void save()} testID="debt-edit-save" />
      </ScrollView>
    </Sheet>
  );
}

/** "Borrowed more": an amount added to what is owed, with "Take that back" on the toast. */
export function BorrowMoreSheet({ open, view, lang, onClose }: { open: boolean; view: DebtView; lang: Lang; onClose: () => void }) {
  const copy = homeCopy(lang);
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const toast = useToast();
  const refresh = useRefresh();
  const { debt } = view;
  const [draft, setDraft, clearDraft] = useSheetDraft(`debt:more:${debt.id}`, { digits: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const kobo = digitsToKobo(draft.digits);

  async function save() {
    if (busy || kobo === null) return;
    setBusy(true);
    setProblem(null);
    try {
      const increase = await addToDebt(debt.id, { amountKobo: kobo, note: draft.note });
      clearDraft();
      onClose();
      void refresh();
      toast.show({
        message: d.moreSaved(formatNaira(kobo)),
        action: {
          label: d.undoMore,
          onPress: () => {
            takeBackIncrease(increase.id)
              .then(refresh)
              .catch(() => toast.show({ message: n.undoProblem }));
          },
        },
      });
    } catch (error) {
      setProblem(debtProblemText(error, d, n, copy));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={d.moreTitle(debt.personName)} lang={lang} testID="debt-borrow-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 pb-2">
        <View className="gap-1">
          <Text variant="label-md">{d.howMuch}</Text>
          <AmountKeypad digits={draft.digits} onPress={(key: KeypadKey) => setDraft((x) => ({ ...x, digits: pressKey(x.digits, key) }))} lang={lang} />
        </View>
        <TextField label={d.noteLabel} value={draft.note} onChangeText={(note) => setDraft((x) => ({ ...x, note }))} placeholder={n.notePlaceholder} maxLength={200} testID="debt-borrow-note" />
        <Text variant="body-sm" className="text-pp-ink-muted">
          {d.borrowNotIncome}
        </Text>
        <ProblemBox text={problem} testID="debt-borrow-problem" />
        <Button label={copy.save} busy={busy} busyLabel={copy.saving} disabled={kobo === null} onPress={() => void save()} testID="debt-borrow-save" />
      </ScrollView>
    </Sheet>
  );
}

/** "Close this debt?": what is left is marked forgiven, never paid. It can be reopened, and gets no celebration. */
export function ForgiveSheet({ open, view, lang, onClose }: { open: boolean; view: DebtView; lang: Lang; onClose: () => void }) {
  const copy = homeCopy(lang);
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const toast = useToast();
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function yes() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await forgive(view.debt.id);
      onClose();
      void refresh();
      toast.show({ message: d.forgiven });
    } catch (error) {
      setProblem(debtProblemText(error, d, n, copy));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={d.forgiveTitle} lang={lang} testID="debt-forgive-sheet">
      <View className="gap-3 pb-2">
        <Text variant="body-md" tabular>
          {d.forgiveBody(formatNaira(view.figures.remainingKobo))}
        </Text>
        <ProblemBox text={problem} testID="debt-forgive-problem" />
        <Button label={d.forgiveYes} busy={busy} busyLabel={copy.saving} onPress={() => void yes()} testID="debt-forgive-yes" />
        <Button label={d.back} variant="ghost" disabled={busy} onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** "Keep the payments in your spending?": Keep them (the default, first) or Delete them too. Then back to the list. */
export function DeleteSheet({ open, view, lang, onClose, onDeleted }: { open: boolean; view: DebtView; lang: Lang; onClose: () => void; onDeleted: () => void }) {
  const copy = homeCopy(lang);
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const toast = useToast();
  const refresh = useRefresh();
  const [busy, setBusy] = useState<"keep" | "remove" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function run(removePayments: boolean) {
    if (busy) return;
    setBusy(removePayments ? "remove" : "keep");
    setProblem(null);
    try {
      await removeDebt(view.debt.id, removePayments);
      onClose();
      void refresh();
      toast.show({ message: d.deleted });
      onDeleted();
    } catch (error) {
      setProblem(debtProblemText(error, d, n, copy));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={d.deleteTitle} lang={lang} testID="debt-delete-sheet">
      <View className="gap-3 pb-2">
        <Text variant="body-md">{d.deleteBody}</Text>
        <ProblemBox text={problem} testID="debt-delete-problem" />
        <Button label={d.deleteKeep} busy={busy === "keep"} busyLabel={copy.saving} disabled={busy === "remove"} onPress={() => void run(false)} testID="debt-delete-keep" />
        <Button label={d.deleteRemove} variant="destructive-ghost" busy={busy === "remove"} busyLabel={copy.saving} disabled={busy === "keep"} onPress={() => void run(true)} testID="debt-delete-remove" />
        <Button label={d.back} variant="ghost" disabled={busy !== null} onPress={onClose} />
      </View>
    </Sheet>
  );
}

