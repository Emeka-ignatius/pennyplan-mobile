import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { AmountKeypad } from "@/components/pp/amount-keypad";
import { Button } from "@/components/ui/button";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { digitsToKobo, pressKey, type KeypadKey } from "@/lib/keypad";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { debtsNativeCopy, debtWords } from "@/lib/messages-native/debts-copy";
import { DebtInputError, type DebtView } from "@/lib/offline-sync/debts";
import { addDebt, addToDebt } from "@/lib/queries/debts";
import { keys } from "@/lib/query/keys";

import { dueOnFor, findOpenSameName } from "./debt-view";
import { DueChips, type DueValue } from "./due-chips";
import { debtProblemText } from "./problems";

interface Draft {
  name: string;
  digits: string;
  /** a preset or a picked day, never "keep" (a new debt has no saved day) */
  due: DueValue;
  note: string;
}
const BLANK: Draft = { name: "", digits: "", due: "none", note: "" };

/**
 * Add a debt (P4-DebtNew): who, how much (the amount keypad, SPEC 13.1 item 8), when it should be cleared (presets, or a day
 * picked in the date dialog) and a note. If an open debt has the same name, ask once: add to it, or keep a separate one. Saved on the phone
 * first with its own id and queued, so it works with no signal. Borrowing is not spending, so no entry is made.
 */
export function AddDebtSheet({ open, views, lang, onClose }: { open: boolean; views: readonly DebtView[]; lang: Lang; onClose: () => void }) {
  const copy = homeCopy(lang);
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft, clearDraft] = useSheetDraft<Draft>("debt:new", BLANK);
  const [step, setStep] = useState<"form" | "exists">("form");
  const [busy, setBusy] = useState(false);
  const [nameProblem, setNameProblem] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const kobo = digitsToKobo(draft.digits);
  const same = findOpenSameName(views, draft.name);

  const close = () => {
    setStep("form");
    onClose();
  };

  async function save(mode: "check" | "separate" | "merge") {
    if (busy || kobo === null) return;
    setNameProblem(null);
    setProblem(null);
    if (mode === "check" && same) return setStep("exists");
    setBusy(true);
    try {
      if (mode === "merge" && same) await addToDebt(same.debt.id, { amountKobo: kobo, note: draft.note });
      else await addDebt({ personName: draft.name, initialKobo: kobo, dueOn: dueOnFor(draft.due, null), note: draft.note });
      clearDraft();
      close();
      void queryClient.invalidateQueries({ queryKey: keys.derived });
      toast.show({ message: d.debtSaved });
    } catch (error) {
      // Everything typed stays; the words say what to change.
      setStep("form");
      const text = debtProblemText(error, d, n, copy);
      if (error instanceof DebtInputError && error.problem === "name") setNameProblem(text);
      else setProblem(text);
    } finally {
      setBusy(false);
    }
  }

  const press = (key: KeypadKey) => setDraft((x) => ({ ...x, digits: pressKey(x.digits, key) }));

  return (
    <Sheet open={open} onClose={close} title={step === "exists" && same ? same.debt.personName : d.addTitle} lang={lang} testID="debt-add-sheet">
      {step === "exists" && same ? (
        <View className="gap-3 pb-2">
          <Text variant="body-md">{d.exists(same.debt.personName)}</Text>
          <Button label={d.existsAdd} busy={busy} busyLabel={copy.saving} onPress={() => void save("merge")} testID="debt-exists-add" />
          <Button label={d.existsSeparate} variant="secondary" disabled={busy} onPress={() => void save("separate")} testID="debt-exists-separate" />
          <Button label={d.back} variant="ghost" disabled={busy} onPress={() => setStep("form")} />
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 pb-2" testID="debt-add-form">
          <TextField
            label={d.who}
            value={draft.name}
            onChangeText={(name) => {
              setDraft((x) => ({ ...x, name }));
              setNameProblem(null);
            }}
            placeholder={d.whoPlaceholder}
            maxLength={40}
            autoComplete="off"
            autoCapitalize="words"
            problem={nameProblem}
            testID="debt-who"
          />
          <View className="gap-1">
            <Text variant="label-md">{d.howMuch}</Text>
            <AmountKeypad digits={draft.digits} onPress={press} lang={lang} />
          </View>
          <DueChips label={d.dueDate} value={draft.due} onChange={(due) => setDraft((x) => ({ ...x, due: due === "keep" ? x.due : due }))} lang={lang} />
          <TextField label={d.noteLabel} value={draft.note} onChangeText={(note) => setDraft((x) => ({ ...x, note }))} placeholder={n.notePlaceholder} maxLength={200} testID="debt-note" />
          <Text variant="body-sm" className="text-pp-ink-muted">
            {`${d.borrowNotIncome} ${d.announcePrivate}`}
          </Text>
          {problem ? (
            <View accessibilityRole="alert" className="rounded-pp-md bg-pp-warning-container p-3" testID="debt-add-problem">
              <Text variant="body-sm">{problem}</Text>
            </View>
          ) : null}
          <Button label={d.saveDebt} busyLabel={copy.saving} busy={busy} disabled={kobo === null} onPress={() => void save("check")} testID="debt-save" />
        </ScrollView>
      )}
    </Sheet>
  );
}
