import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";

import { Segmented } from "@/components/activity/segmented";
import { AmountKeypad } from "@/components/pp/amount-keypad";
import { CategoryTile } from "@/components/pp/category-tile";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Check } from "@/components/ui/icons";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { digitsToKobo, koboToDigits, pressKey, type KeypadKey } from "@/lib/keypad";
import { homeCopy } from "@/lib/messages/copy";
import { friendlyError, type FriendlyMessage, type Lang } from "@/lib/messages/messages";
import { budgetsCopy } from "@/lib/messages-native/budgets-copy";
import { formatNaira } from "@/lib/money";
import { archiveBudget, createBudget, updateBudget, useBudgetCategories, type Budget, type BudgetPeriod } from "@/lib/queries/budgets";
import { keys } from "@/lib/query/keys";
import { usePalette } from "@/theme/palette";

import { daysInPeriod, existing, plannedInCategories, wholeNaira } from "./budget-logic";
import { Gauge } from "../debts/icons";

/** Which budget sheet is open: a new one (maybe with a starting choice), or an existing one to change. */
export type BudgetTarget = { kind: "new"; period?: BudgetPeriod; all?: boolean } | { kind: "edit"; id: string; carried?: string };

const ALL = "all";

interface Draft {
  period: BudgetPeriod;
  /** "all", a category id, or null while nothing is chosen */
  pick: string | null;
  digits: string;
}

/**
 * Add a budget, or change the amount of one (P4-BudgetNew): what it is for, how often, how much, on the amount keypad. A budget
 * belongs to one category (or all spending) and one period; to change those, remove it and add another (as on the web). Nothing
 * asks for a salary. Closing keeps what was typed (`useSheetDraft`); a save that could not reach the API keeps it too.
 */
export function BudgetSheet({ target, budgets, lang, onClose, onSwitch }: { target: BudgetTarget | null; budgets: readonly Budget[]; lang: Lang; onClose: () => void; onSwitch: (next: BudgetTarget) => void }) {
  const copy = homeCopy(lang);
  // Keep drawing the last form while the sheet slides away.
  const [last, setLast] = useState<BudgetTarget | null>(target);
  if (target && target !== last) setLast(target);
  const shown = target ?? last;
  const editing = shown?.kind === "edit" ? (budgets.find((b) => b.id === shown.id) ?? null) : null;
  const draftName = shown?.kind === "edit" ? `budget:${shown.id}` : "budget:new";
  return (
    <Sheet open={!!target} onClose={onClose} title={editing ? copy.budgetEditTitle : copy.budgetNewTitle} lang={lang} testID="budget-sheet">
      {shown ? <BudgetForm key={draftName} draftName={draftName} target={shown} editing={editing} budgets={budgets} lang={lang} onClose={onClose} onSwitch={onSwitch} /> : null}
    </Sheet>
  );
}

function BudgetForm({ draftName, target, editing, budgets, lang, onClose, onSwitch }: { draftName: string; target: BudgetTarget; editing: Budget | null; budgets: readonly Budget[]; lang: Lang; onClose: () => void; onSwitch: (next: BudgetTarget) => void }) {
  const { colour } = usePalette();
  const copy = homeCopy(lang);
  const words = budgetsCopy(lang);
  const toast = useToast();
  const queryClient = useQueryClient();
  const categories = useBudgetCategories();

  const [draft, setDraft, clearDraft] = useSheetDraft<Draft>(draftName, () => {
    if (editing) return { period: editing.period, pick: editing.categoryId ?? ALL, digits: koboToDigits(editing.amountKobo) };
    const period = target.kind === "new" && target.period ? target.period : "WEEK";
    const allFree = !existing(budgets, null, period);
    return { period, pick: allFree && (target.kind !== "new" || target.all !== false) ? ALL : null, digits: "" };
  });
  // An amount typed before moving to a budget that is already set comes with it (nothing typed is lost).
  const carried = target.kind === "edit" ? target.carried : undefined;
  useEffect(() => {
    if (carried) setDraft((d) => ({ ...d, digits: carried }));
  }, [carried, setDraft]);

  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [problem, setProblem] = useState<FriendlyMessage | null>(null);

  const period = editing?.period ?? draft.period;
  const kobo = digitsToKobo(draft.digits);
  const categoryId = draft.pick === ALL ? null : draft.pick;
  const overall = existing(budgets, null, period);
  const isCategory = editing ? editing.categoryId !== null : categoryId !== null;
  const planned = isCategory ? plannedInCategories(budgets, period, { excludeId: editing?.id, adding: kobo ?? 0 }) : 0;
  const plannedMore = !!overall && isCategory && planned > overall.amountKobo;
  const perDay = kobo ? wholeNaira(kobo / daysInPeriod(period)) : null;

  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.derived });

  /** A choice that is already set opens that budget to change, with what was typed (never a dead end). */
  function choose(pick: string) {
    const set = existing(budgets, pick === ALL ? null : pick, draft.period);
    if (set) return onSwitch({ kind: "edit", id: set.id, carried: draft.digits || undefined });
    setDraft((d) => ({ ...d, pick }));
  }

  function changePeriod(next: BudgetPeriod) {
    // a choice already set in the other period is cleared, so nothing can be saved twice (as on the web)
    setDraft((d) => ({ ...d, period: next, pick: d.pick !== null && existing(budgets, d.pick === ALL ? null : d.pick, next) ? null : d.pick }));
  }

  async function save() {
    if (busy || kobo === null || (!editing && draft.pick === null)) return;
    setBusy("save");
    setProblem(null);
    try {
      if (editing) await updateBudget(editing.id, kobo);
      else await createBudget({ categoryId, period, amountKobo: kobo });
      clearDraft();
      onClose();
      void refresh();
      toast.show({ message: copy.budgetSaved });
    } catch (error) {
      // The amount stays on the keypad, so nothing typed is lost.
      setProblem(friendlyError(error, lang));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!editing || busy) return;
    const { id, categoryId: cid, period: p, amountKobo } = editing;
    setBusy("remove");
    setProblem(null);
    try {
      await archiveBudget(id);
      clearDraft();
      onClose();
      void refresh();
      toast.show({
        message: copy.budgetRemoved,
        action: {
          label: copy.undo,
          onPress: () => {
            createBudget({ categoryId: cid, period: p, amountKobo })
              .then(refresh)
              .catch((error: unknown) => {
                const m = friendlyError(error, lang);
                toast.show({ message: `${m.title}. ${m.body}` });
              });
          },
        },
      });
    } catch (error) {
      setProblem(friendlyError(error, lang));
    } finally {
      setBusy(null);
    }
  }

  const press = (key: KeypadKey) => setDraft((d) => ({ ...d, digits: pressKey(d.digits, key) }));
  const choices: { id: string; name: string; categoryId: string | null }[] = [{ id: ALL, name: copy.budgetAllSpending, categoryId: null }, ...categories.list.map((c) => ({ id: c.id, name: c.name, categoryId: c.id }))];

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 pb-2" testID="budget-form">
      {editing ? (
        <View className="min-h-touch flex-row items-center gap-3 rounded-pp-md bg-pp-sunken px-3 py-2">
          {editing.categoryId ? (
            <CategoryTile categoryId={editing.categoryId} type="EXPENSE" />
          ) : (
            <View className="h-10 w-10 items-center justify-center rounded-pp-md bg-pp-brand-container">
              <Gauge size={22} strokeWidth={1.75} color={colour("on-brand-container")} />
            </View>
          )}
          <Text variant="body-md" weight="semibold" numberOfLines={1} className="flex-1">
            {editing.categoryName ?? copy.budgetAllSpending}
          </Text>
          <Text variant="body-sm" className="text-pp-ink-muted">
            {editing.period === "WEEK" ? copy.budgetEveryWeek : copy.budgetEveryMonth}
          </Text>
        </View>
      ) : (
        <>
          <View className="gap-2">
            <Text variant="label-md">{copy.budgetAppliesTo}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-2 py-1.5" accessibilityLabel={copy.budgetAppliesTo}>
              {choices.map((c) => {
                const taken = !!existing(budgets, c.categoryId, draft.period);
                return (
                  <Chip
                    key={c.id}
                    label={c.name}
                    selected={draft.pick === c.id}
                    icon={taken ? Check : undefined}
                    accessibilityLabel={taken ? `${c.name}, ${copy.budgetAlreadySet}` : c.name}
                    onPress={() => choose(c.id)}
                    testID={`budget-pick-${c.id}`}
                  />
                );
              })}
            </ScrollView>
          </View>
          <View className="gap-2">
            <Text variant="label-md">{copy.budgetHowOften}</Text>
            <Segmented
              label={copy.budgetHowOften}
              value={draft.period}
              options={[
                ["WEEK", copy.budgetEveryWeek],
                ["MONTH", copy.budgetEveryMonth],
              ]}
              onChange={changePeriod}
              testID="budget-period"
            />
          </View>
        </>
      )}

      <View className="gap-1">
        <Text variant="label-md">{copy.budgetLimitLabel(period)}</Text>
        <AmountKeypad digits={draft.digits} onPress={press} lang={lang} />
        {perDay !== null ? (
          <Text variant="body-sm" className="text-pp-ink-muted" tabular testID="budget-per-day">
            {copy.budgetADay(formatNaira(perDay))}
          </Text>
        ) : null}
        <Text variant="body-sm" className="text-pp-ink-subtle">
          {copy.budgetNoSalary}
        </Text>
      </View>

      {plannedMore && overall ? (
        <Card variant="tip" accessibilityLiveRegion="polite">
          <Text variant="body-sm" tabular>
            {copy.budgetPlannedMore(formatNaira(planned), formatNaira(overall.amountKobo))}
          </Text>
        </Card>
      ) : null}

      {problem ? (
        <View accessibilityRole="alert" className="gap-1 rounded-pp-md bg-pp-warning-container p-3" testID="budget-problem">
          <Text variant="label-md">{problem.title}</Text>
          <Text variant="body-sm">{problem.body}</Text>
        </View>
      ) : null}

      <View className="gap-2">
        {!editing && draft.pick === null ? (
          <Text variant="body-sm" className="text-center text-pp-ink-muted">
            {copy.budgetChooseFirst}
          </Text>
        ) : null}
        <Button label={words.saveBudget} busyLabel={copy.saving} busy={busy === "save"} disabled={busy === "remove" || kobo === null || (!editing && draft.pick === null)} onPress={() => void save()} testID="budget-save" />
        {editing ? <Button label={copy.budgetRemove} variant="destructive-ghost" busyLabel={copy.budgetRemove} busy={busy === "remove"} disabled={busy === "save"} onPress={() => void remove()} testID="budget-remove" /> : null}
      </View>
    </ScrollView>
  );
}
