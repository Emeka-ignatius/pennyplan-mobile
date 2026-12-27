import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";

import { Segmented } from "@/components/activity/segmented";
import { useDeleteWithUndo } from "@/components/activity/use-delete-with-undo";
import { ChannelChips, SheetNote } from "@/components/add/parts";
import { useLang } from "@/components/home/hooks";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { SHEET_DELETE_VARIANT } from "@/components/ui/pending-decisions";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { BUSINESS_CATEGORIES, type BusinessKind } from "@/lib/business/business-fields";
import { COST_OF_GOODS } from "@/lib/business/business-math";
import { homeCopy } from "@/lib/messages/copy";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import { formatNaira, parseNairaInput } from "@/lib/money";
import { deleteEntry, saveEntryChange, useLocalEntry } from "@/lib/queries/activity";
import { useAccountList } from "@/lib/queries/add-lists";
import { saveBusinessEntry, useBusinessState } from "@/lib/queries/business";

import {
  blankBusinessForm,
  categoryName,
  checkBusinessEdit,
  checkBusinessForm,
  fillFromWords,
  formFromEntry,
  isBusinessFormFilled,
  isEditableBusinessEntry,
  kindTitle,
  withBusinessKind,
  type BusinessForm,
  type BusinessFormProblem,
} from "./business-logic";

interface Draft {
  form: BusinessForm;
  text: string;
}
const blank = (): Draft => ({ form: blankBusinessForm(), text: "" });

/**
 * "Add to your business" (B1-AddSale, -AddCost, -AddCapital, -AddDraw; the web's `BusinessAddSheet`): tabs Sale · Cost · Capital ·
 * Taken out, a box that reads typed words ("sold 15000", "rice and oil 20000") with no signal needed, the amount, what a cost was
 * for, how they paid, the day and a note. Nothing is saved until "Log it"; then the entry goes into the phone's outbox with BOTH
 * business fields and a client UUID, before any network call, and a send is asked for. Closing keeps the draft (SPEC 13.1 item 9).
 *
 * With `?entry=<id>` the same card changes an existing business entry, or deletes it (then Undo).
 */
export function BusinessAddScreen() {
  const lang = useLang();
  const b = businessWords(lang);
  const w = businessNativeCopy(lang);
  const copy = homeCopy(lang);
  const toast = useToast();
  const params = useLocalSearchParams<{ entry?: string; kind?: string }>();
  const editId = typeof params.entry === "string" && params.entry ? params.entry : null;
  const state = useBusinessState();
  const accounts = useAccountList();
  const existing = useLocalEntry(editId);
  const deleteWithUndo = useDeleteWithUndo(lang);

  const [draft, setDraft, clearDraft] = useSheetDraft<Draft>("business-add", blank);
  const [editForm, setEditForm] = useState<BusinessForm | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const [problem, setProblem] = useState<BusinessFormProblem | null>(null);
  const [saveProblem, setSaveProblem] = useState(false);
  const [saving, setSaving] = useState(false);
  const closing = useRef(false);

  // A link may say which tab to start on; it never throws away what was typed.
  useEffect(() => {
    const kind = params.kind?.toUpperCase();
    if (!editId && (kind === "SALE" || kind === "COST" || kind === "CAPITAL_IN" || kind === "OWNER_DRAW")) setDraft((d) => ({ ...d, form: withBusinessKind(d.form, kind) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.kind, editId]);

  // Changing an entry: fill the card from it once.
  const entry = existing.data;
  // Filled once from the saved entry (while rendering, not in an effect); after that the typing is never overwritten.
  if (editId && isEditableBusinessEntry(entry) && !editForm) setEditForm(formFromEntry(entry));

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (router.canGoBack()) router.back();
    else router.replace("/business");
  };

  // Someone known to have no business (or who turned it off) has nothing to add to. With no signal it is not known, so it opens.
  const noBusiness = !!state.data && (!state.data.business || state.data.business.paused);
  useEffect(() => {
    if (noBusiness) close();
  }, [noBusiness]);

  const editing = editId !== null;
  const form = editing ? editForm : draft.form;
  const setForm = (next: (f: BusinessForm) => BusinessForm) => (editing ? setEditForm((f) => (f ? next(f) : f)) : setDraft((d) => ({ ...d, form: next(d.form) })));
  const patch = (changes: Partial<BusinessForm>) => setForm((f) => ({ ...f, ...changes }));

  const read = () => {
    const typed = draft.text.trim();
    if (!typed || !form) return;
    const { form: next, found } = fillFromWords(form, typed);
    setDraft((d) => ({ ...d, form: next, text: "" }));
    setProblem(null);
    setHeard(checkBusinessForm(next).ok ? b.filledAll : found.amount || found.kind ? b.filledSome : b.filledNothing);
  };

  async function save(another: boolean) {
    if (saving || !form) return;
    const checked = checkBusinessForm(form);
    if (!checked.ok) return setProblem(checked.problem);
    setProblem(null);
    setSaveProblem(false);
    setSaving(true);
    try {
      const saved = await saveBusinessEntry(checked.entry);
      const kind = form.kind;
      clearDraft();
      if (another) setDraft({ form: blankBusinessForm(kind), text: "" });
      setHeard(null);
      toast.show({
        message: kind === "OWNER_DRAW" ? b.savedTakenOut : copy.savedOnPhone,
        aboveNav: true,
        action: { label: copy.undo, onPress: () => void deleteEntry(saved.id).then(() => toast.show({ message: copy.entryRemoved }), () => undefined) },
      });
      if (!another) close();
    } catch {
      setSaveProblem(true); // what was typed stays on the card
    } finally {
      setSaving(false);
    }
  }

  async function saveChange() {
    if (saving || !form || !entry) return;
    const checked = checkBusinessEdit(entry, form);
    if (!checked.ok) return setProblem(checked.problem);
    setProblem(null);
    setSaveProblem(false);
    setSaving(true);
    try {
      await saveEntryChange(entry.id, checked.changes);
      toast.show({ message: copy.savedOnPhone, aboveNav: true });
      close();
    } catch {
      setSaveProblem(true);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!entry || saving) return;
    setSaving(true);
    const gone = await deleteWithUndo(entry, entry.note?.trim() || kindTitle(b, entry));
    setSaving(false);
    if (gone) close();
  }

  const title = editing ? w.editTitle : b.addTitle;

  if (editing && (existing.isPending || (entry && !form))) {
    return (
      <Sheet open onClose={close} title={title} lang={lang} testID="biz-add-sheet">
        <View className="h-40" />
      </Sheet>
    );
  }
  if (!form || (editing && !isEditableBusinessEntry(entry))) {
    return (
      <Sheet open onClose={close} title={title} lang={lang} testID="biz-add-sheet">
        <SheetNote tone="info" testID="biz-entry-gone">
          {w.entryGone}
        </SheetNote>
      </Sheet>
    );
  }

  const amountProblem = problem && problem !== "category" ? { empty: copy.noAmount, unreadable: copy.amountUnreadable, zero: copy.amountZero, "too-big": copy.amountTooBig }[problem] : null;
  const typed = parseNairaInput(form.amountText.replace(/\.$/, ""));
  const hint = { SALE: b.hintSale, COST: b.hintCost, CAPITAL_IN: b.hintCapital, OWNER_DRAW: b.hintTakenOut }[form.kind];
  const pickedDay = form.when !== "today" && form.when !== "yesterday" ? form.when : null;

  return (
    <Sheet open onClose={close} title={title} lang={lang} testID="biz-add-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerClassName="gap-3 pb-1" testID="biz-add-scroll">
        <Segmented<BusinessKind>
          label={b.tabsLabel}
          value={form.kind}
          onChange={(kind) => {
            setForm((f) => withBusinessKind(f, kind));
            setProblem(null);
          }}
          options={[
            ["SALE", b.tabSale],
            ["COST", b.tabCost],
            ["CAPITAL_IN", b.tabCapital],
            ["OWNER_DRAW", b.tabTakenOut],
          ]}
          testID="biz-kind"
        />
        <Text variant="body-sm" className="text-pp-ink-muted" testID="biz-hint">
          {hint}
        </Text>

        {editing ? null : (
          <View>
            <View className="flex-row items-end gap-2">
              <View className="flex-1">
                <TextField label={b.typeLabel} value={draft.text} onChangeText={(text) => setDraft((d) => ({ ...d, text: text.slice(0, 200) }))} placeholder={w.barExample} autoComplete="off" autoCorrect={false} returnKeyType="go" onSubmitEditing={read} testID="biz-words" />
              </View>
              <Button variant="tonal" label={b.typeButton} disabled={!draft.text.trim()} onPress={read} testID="biz-fill" />
            </View>
            {heard ? (
              <Text variant="body-sm" className="mt-1 text-pp-ink-muted" accessibilityLiveRegion="polite" testID="biz-heard">
                {heard}
              </Text>
            ) : null}
          </View>
        )}

        {saveProblem ? <SheetNote testID="biz-save-problem">{b.couldNotSave}</SheetNote> : null}

        <TextField label={copy.amountLabel} value={form.amountText} onChangeText={(amountText) => patch({ amountText })} keyboardType="decimal-pad" problem={amountProblem} testID="biz-amount" />

        {form.kind === "COST" ? (
          <View>
            <Text variant="label-md">{b.costForLabel}</Text>
            <View accessibilityLabel={b.costForLabel} className="mt-2 flex-row flex-wrap gap-2">
              {BUSINESS_CATEGORIES.map((c) => (
                <Chip
                  key={c}
                  label={categoryName(b, c)}
                  selected={form.category === c}
                  outlined={form.category !== c && problem === "category"}
                  onPress={() => {
                    patch({ category: c });
                    setProblem(null);
                  }}
                  testID={`biz-cat-${c}`}
                />
              ))}
            </View>
            {problem === "category" ? (
              <Text variant="body-sm" className="mt-1 text-pp-warning" accessibilityLiveRegion="polite" testID="biz-cat-problem">
                {b.costForProblem}
              </Text>
            ) : null}
            {form.category ? <SheetNote tone="info">{COST_OF_GOODS.has(form.category) ? w.costOfGoodsNote : w.runningCostNote}</SheetNote> : null}
          </View>
        ) : null}

        {accounts.length > 0 ? (
          <View>
            <Text variant="label-md">{w.howPaid}</Text>
            <ChannelChips accounts={accounts} selectedId={form.accountId} onPick={(id) => patch({ accountId: form.accountId === id ? null : id })} label={w.howPaid} />
          </View>
        ) : null}

        <View>
          <Text variant="label-md">{w.when}</Text>
          <View className="mt-2 flex-row flex-wrap gap-2">
            <Chip label={copy.dateToday} selected={form.when === "today"} onPress={() => patch({ when: "today" })} testID="biz-when-today" />
            <Chip label={copy.dateYesterday} selected={form.when === "yesterday"} onPress={() => patch({ when: "yesterday" })} testID="biz-when-yesterday" />
            {pickedDay ? <Chip label={pickedDay.split("-").reverse().join("/")} selected onPress={() => undefined} /> : null}
          </View>
        </View>

        <TextField label={copy.noteLabel} value={form.note} onChangeText={(note) => patch({ note: note.slice(0, 200) })} testID="biz-note" />

        <View className="gap-2 pt-1">
          {editing ? (
            <>
              <Button label={b.save} busyLabel={b.saving} busy={saving} onPress={() => void saveChange()} testID="biz-save-change" />
              <Button variant={SHEET_DELETE_VARIANT} label={w.delete} disabled={saving} onPress={() => void remove()} testID="biz-delete" />
            </>
          ) : (
            <>
              <Button label={typed.ok ? `${b.logIt} · ${formatNaira(typed.kobo)}` : b.logIt} busyLabel={copy.saving} busy={saving} onPress={() => void save(false)} testID="biz-log" />
              <Button variant="tonal" label={b.logItAnother} disabled={saving} onPress={() => void save(true)} testID="biz-log-another" />
              {isBusinessFormFilled(form) ? (
                <Button
                  variant="ghost"
                  label={b.startAgain}
                  disabled={saving}
                  onPress={() => {
                    setDraft({ form: blankBusinessForm(form.kind), text: "" });
                    setHeard(null);
                    setProblem(null);
                    setSaveProblem(false);
                  }}
                  testID="biz-start-again"
                />
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </Sheet>
  );
}
