import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";

import { Segmented } from "@/components/activity/segmented";
import { timeLabel } from "@/components/activity/format";
import { useDeleteWithUndo } from "@/components/activity/use-delete-with-undo";
import { useAiConsent } from "@/components/add/ai-consent";
import { CaptureNote } from "@/components/add/capture-note";
import { SheetNote } from "@/components/add/parts";
import { useSpeak } from "@/components/add/use-speak";
import { useLang, useOnline } from "@/components/home/hooks";
import { EntryRow } from "@/components/pp/entry-row";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { useDateDialog } from "@/components/ui/date-field";
import { Calendar, Check, Info, Mic, Plus, Sparkle } from "@/components/ui/icons";
import { SHEET_DELETE_VARIANT } from "@/components/ui/pending-decisions";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { formatElapsed } from "@/lib/capture/voice";
import type { BusinessCategory, BusinessKind } from "@/lib/business/business-fields";
import { COST_OF_GOODS } from "@/lib/business/business-math";
import { saleSuggestions } from "@/lib/business/business-sells";
import { homeCopy } from "@/lib/lang/words";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import { suggestionName } from "@/lib/messages-native/business-onboarding-copy";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import { formatNaira, parseNairaInput } from "@/lib/money";
import { deleteEntry, saveEntryChange, useLocalEntry } from "@/lib/queries/activity";
import { useAccountList } from "@/lib/queries/add-lists";
import { saveBusinessEntry, useBusinessEntries, useBusinessState, useMyBusiness } from "@/lib/queries/business";
import type { CaptureResponse } from "@/lib/queries/capture";
import { usePalette } from "@/theme/palette";
import { FAMILY } from "@/theme/fonts";

import {
  applyWords,
  blankBusinessForm,
  checkBusinessEdit,
  checkBusinessForm,
  formFromEntry,
  homeFigures,
  isEditableBusinessEntry,
  recentItems,
  saleItemChips,
  withBusinessKind,
  type BusinessForm,
  type BusinessFormProblem,
} from "./business-logic";
import { BusinessTile, COST_TILE_ORDER, CostTile, KIND_VISUALS } from "./business-visuals";
import { entryName } from "./home-parts";

interface Draft {
  form: BusinessForm;
  /** the words box */
  text: string;
  /** the card as it was before the words touched it (see `applyWords`); null while the box is empty */
  base: BusinessForm | null;
  /** the amount came from the words (the "✓ Filled in from your words" line) */
  filled: boolean;
}
const blank = (kind: BusinessKind = "SALE"): Draft => ({ form: blankBusinessForm(kind), text: "", base: null, filled: false });

/** "12500" as the box shows it after the words filled it: "12,500". */
const grouped = (amount: string): string => {
  const read = parseNairaInput(amount);
  return read.ok ? formatNaira(read.kobo).replace(/^-?₦/, "") : amount;
};

/** A day as "YYYY-MM-DD" on the phone's calendar. */
const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The blue information box (B1-AddCost, -AddCapital, -AddDraw): the ⓘ, a bold lead, then the words. */
function InfoBox({ lead, children, testID }: { lead?: string; children: ReactNode; testID?: string }) {
  const { colour } = usePalette();
  return (
    <View className="flex-row items-start gap-2.5 rounded-pp-md bg-pp-info-container px-3 py-2.5" testID={testID}>
      <View className="mt-px" importantForAccessibility="no-hide-descendants">
        <Info size={18} strokeWidth={1.75} color={colour("ink")} />
      </View>
      <Text variant="body-sm" className="flex-1 text-pp-ink">
        {lead ? (
          <Text variant="body-sm" weight="semibold" className="text-pp-ink">
            {`${lead} `}
          </Text>
        ) : null}
        {children}
      </Text>
    </View>
  );
}

/** A group of choice chips under a label; the chosen one gets a tick (B1-AddSale "What was sold", "How they paid"). */
function ChoiceChips({ label, options, selected, onPick, extra, testID }: { label: string; options: { key: string; label: string }[]; selected: string | null; onPick: (key: string) => void; extra?: ReactNode; testID: string }) {
  return (
    <View accessibilityLabel={label} testID={testID}>
      <Text variant="label-md" className="mb-1.5">
        {label}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {options.map((o) => {
          const on = o.key === selected;
          return <Chip key={o.key} label={o.label} selected={on} outlined={!on} icon={on ? Check : undefined} onPress={() => onPick(o.key)} testID={`${testID}-${o.label}`} />;
        })}
        {extra}
      </View>
    </View>
  );
}

const sameItem = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * "Add to your business" (B1-AddSale, -AddCost, -AddCapital, -AddDraw): Sale · Cost · Put in · Took out, a words box that fills
 * the card as you type ("sold 5 jollof packs 12500", no signal needed) with the mic beside it on Sale and Cost, the amount, then
 * what the tab asks (what was sold, the cost tiles, where the money came from, what it was taken for), how it was paid, the day,
 * and one "Save sale" button. Nothing is saved until then; the entry goes into the phone's outbox with BOTH business fields and a
 * client UUID before any network call, and a send is asked for. Closing keeps the draft (SPEC 13.1 item 9).
 *
 * With `?entry=<id>` the same card changes an existing business entry, or deletes it (then Undo). With `?speak=1` (the Home's mic)
 * the mic starts at once.
 */
export function BusinessAddScreen() {
  const { colour } = usePalette();
  const lang = useLang();
  const b = businessWords(lang);
  const w = businessNativeCopy(lang);
  const s = businessScreenCopy(lang);
  const copy = homeCopy(lang);
  const toast = useToast();
  const online = useOnline();
  const consent = useAiConsent(lang);
  const dialog = useDateDialog();
  const params = useLocalSearchParams<{ entry?: string; kind?: string; speak?: string }>();
  const editId = typeof params.entry === "string" && params.entry ? params.entry : null;
  const state = useBusinessState();
  // what the business sells, remembered on the phone too, so the suggestions are there with no signal
  const my = useMyBusiness();
  const sells = "business" in my ? my.business.sells : null;
  const accounts = useAccountList();
  const entries = useBusinessEntries();
  const existing = useLocalEntry(editId);
  const deleteWithUndo = useDeleteWithUndo(lang);

  const [draft, setDraft, clearDraft] = useSheetDraft<Draft>("business-add", () => blank());
  const [editForm, setEditForm] = useState<BusinessForm | null>(null);
  const [problem, setProblem] = useState<BusinessFormProblem | null>(null);
  const [saveProblem, setSaveProblem] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newItem, setNewItem] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const closing = useRef(false);

  const typeWords = (text: string) =>
    setDraft((d) => {
      const base = d.base ?? d.form;
      if (!text.trim()) return { ...d, text, base: null, form: base, filled: false };
      const read = applyWords(base, text);
      return { ...d, text, base, form: read.form, filled: read.filledAmount };
    });

  const onCapture = (capture: CaptureResponse) => {
    const heard = capture.transcript?.trim() || [capture.draft.note?.trim(), capture.draft.amountKobo ? String(capture.draft.amountKobo / 100) : ""].filter(Boolean).join(" ");
    if (heard) typeWords(heard.slice(0, 200));
  };
  const speak = useSpeak({ lang, online, ensureConsent: consent.ensure, onCapture });

  // A link may say which tab to start on; it never throws away what was typed.
  useEffect(() => {
    const kind = params.kind?.toUpperCase();
    if (!editId && (kind === "SALE" || kind === "COST" || kind === "CAPITAL_IN" || kind === "OWNER_DRAW")) setDraft((d) => ({ ...d, form: withBusinessKind(d.form, kind), base: d.base ? withBusinessKind(d.base, kind) : null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.kind, editId]);

  // The Home's mic: start listening at once (the tap that opened the sheet is the person's own).
  const spoke = useRef(false);
  useEffect(() => {
    if (spoke.current || editId || params.speak !== "1") return;
    spoke.current = true;
    speak.toggle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.speak, editId]);

  // Changing an entry: fill the card from it once (while rendering, not in an effect); after that the typing is never overwritten.
  const entry = existing.data;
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
  /** A choice made on the card: it changes the card, and the card the words start from, so the next word keeps it. */
  const patch = (changes: Partial<BusinessForm>) =>
    editing ? setEditForm((f) => (f ? { ...f, ...changes } : f)) : setDraft((d) => ({ ...d, form: { ...d.form, ...changes }, base: d.base ? { ...d.base, ...changes } : null, filled: "amountText" in changes ? false : d.filled }));
  const setKind = (kind: BusinessKind) => {
    setProblem(null);
    if (editing) return setEditForm((f) => (f ? withBusinessKind(f, kind) : f));
    setDraft((d) => ({ ...d, form: { ...withBusinessKind(d.form, kind), note: d.form.kind === kind ? d.form.note : "" }, base: d.base ? { ...withBusinessKind(d.base, kind), note: "" } : null }));
  };

  const items = useMemo(() => recentItems(entries.data ?? []), [entries.data]);
  const suggestions = useMemo(() => saleSuggestions(sells).map((item) => suggestionName(lang, item)), [sells, lang]);
  const figures = useMemo(() => (entries.data ? homeFigures(entries.data, null) : null), [entries.data]);

  async function save() {
    if (saving || !form) return;
    const checked = checkBusinessForm(form);
    if (!checked.ok) return setProblem(checked.problem);
    setProblem(null);
    setSaveProblem(false);
    setSaving(true);
    try {
      const saved = await saveBusinessEntry(checked.entry);
      clearDraft();
      toast.show({
        message: s.saved(entryName(checked.entry, lang), formatNaira(checked.entry.amountKobo)),
        tick: true,
        aboveNav: true,
        action: { label: copy.undo, onPress: () => void deleteEntry(saved.id).then(() => toast.show({ message: copy.entryRemoved }), () => undefined) },
      });
      close();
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
      toast.show({ message: copy.savedOnPhone, tick: true, aboveNav: true });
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
    const gone = await deleteWithUndo(entry, entry.note?.trim() || entryName(entry, lang));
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

  const kind = form.kind;
  const amountProblem = problem && problem !== "category" ? { empty: copy.noAmount, unreadable: copy.amountUnreadable, zero: copy.amountZero, "too-big": copy.amountTooBig }[problem] : null;
  const typed = parseNairaInput(form.amountText.replace(/\.$/, ""));
  const hint = { SALE: s.hintSale, COST: s.hintCost, CAPITAL_IN: s.hintPutIn, OWNER_DRAW: s.hintTookOut }[kind];
  const example = { SALE: s.exampleSale, COST: s.exampleCost, CAPITAL_IN: s.examplePutIn, OWNER_DRAW: s.exampleTookOut }[kind];
  const saveLabel = { SALE: s.saveSale, COST: s.saveCost, CAPITAL_IN: s.savePutIn, OWNER_DRAW: s.saveTookOut }[kind];
  const withMic = !editing && (kind === "SALE" || kind === "COST");
  const recording = speak.phase === "recording";
  const listening = recording ? copy.listening(formatElapsed(speak.seconds)) : speak.phase === "reading" ? copy.readingVoice : null;

  // The day row: "Today, 2:15 pm  Change" (the time is now; the day can be moved back, never forward).
  const today = dayOf(now);
  const yesterday = dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const at = timeLabel(now.toISOString());
  const pickedDay = form.when === "today" ? today : form.when === "yesterday" ? yesterday : form.when;
  const whenWords = form.when === "today" ? s.whenToday(at) : form.when === "yesterday" ? s.whenYesterday(at) : s.whenDay(new Date(`${pickedDay}T12:00:00`).toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" }), at);
  const pickDay = () =>
    dialog.pickDay({
      value: pickedDay,
      max: today,
      title: s.whenLabel,
      onPick: (day) => patch({ when: day === today ? "today" : day === yesterday ? "yesterday" : day }),
    });

  // Sale: "What was sold". The item is what the sale is called (its note): the person's own recent ones first, then the suggestions
  // for what the business sells, never twice; "+ New item" always stays.
  const itemChips = kind === "SALE" ? saleItemChips({ current: form.note, recent: items, suggestions }) : [];
  const pickNote = (value: string) => patch({ note: sameItem(form.note, value) ? "" : value });

  // Put in: what the business still has to earn back after this one.
  const left = figures?.allTime ? Math.max(0, figures.allTime.capitalInKobo - (figures.allTime.earnedBackKobo ?? 0)) : null;
  const afterThis = left !== null && typed.ok ? formatNaira(left + typed.kobo) : null;

  const channels = accounts.length > 0 ? (
    <ChoiceChips
      label={kind === "SALE" ? s.howTheyPaid : s.howYouPaid}
      options={accounts.map((a) => ({ key: a.id, label: a.name }))}
      selected={form.accountId}
      onPick={(id) => patch({ accountId: form.accountId === id ? null : id })}
      testID="biz-paid"
    />
  ) : null;

  return (
    <Sheet open onClose={close} title={title} lang={lang} testID="biz-add-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerClassName="gap-2.5 pb-1" testID="biz-add-scroll">
        <Segmented<BusinessKind>
          label={b.tabsLabel}
          value={kind}
          tone="navy"
          onChange={setKind}
          options={[
            ["SALE", b.tabSale],
            ["COST", b.tabCost],
            ["CAPITAL_IN", s.tabPutIn],
            ["OWNER_DRAW", s.tabTookOut],
          ]}
          testID="biz-kind"
        />
        <Text variant="body-sm" className="text-pp-ink-muted" testID="biz-hint">
          {hint}
        </Text>

        {editing ? null : (
          <View>
            <View className="min-h-14 flex-row items-center gap-2.5 rounded-pp-lg border border-pp-input-border bg-pp-surface py-1 pl-3.5 pr-1">
              <Sparkle size={22} strokeWidth={1.75} color={colour("brand")} fill={colour("brand")} fillOpacity={0.2} />
              <TextInput
                value={draft.text}
                onChangeText={(t) => typeWords(t.replace(/\s*[\r\n]+\s*/g, " ").slice(0, 200))}
                placeholder={example}
                // ink-muted, so the example reads as a hint next to the ink of typed words (owner, dark screenshots)
                placeholderTextColor={colour("ink-muted")}
                accessibilityLabel={b.typeLabel}
                autoComplete="off"
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="done"
                className="h-touch min-w-0 flex-1 text-body-lg"
                style={{ fontFamily: FAMILY.regular, color: colour("ink"), paddingVertical: 0 }}
                testID="biz-words"
              />
              {withMic ? (
                <Pressable
                  onPress={speak.toggle}
                  disabled={speak.phase === "reading" || speak.phase === "starting"}
                  accessibilityRole="button"
                  accessibilityLabel={recording ? s.stopSpeaking : s.speakInstead}
                  accessibilityState={{ selected: recording, busy: speak.phase === "reading" }}
                  className={`h-touch w-touch items-center justify-center rounded-pp-md ${recording ? "bg-pp-brand" : "bg-pp-brand-container"} active:opacity-90`}
                  testID="biz-mic"
                >
                  <Mic size={22} strokeWidth={1.75} color={colour(recording ? "on-brand" : "on-brand-container")} />
                </Pressable>
              ) : null}
            </View>
            {listening ? (
              <Text variant="body-sm" className="mt-1 text-pp-ink-muted" accessibilityLiveRegion="polite" tabular testID="biz-listening">
                {listening}
              </Text>
            ) : null}
            {consent.card}
            {speak.problem ? <CaptureNote problem={speak.problem} lang={lang} onTypeInstead={() => speak.setProblem(null)} /> : null}
          </View>
        )}

        {saveProblem ? <SheetNote testID="biz-save-problem">{b.couldNotSave}</SheetNote> : null}

        <View>
          <View className="mb-1.5 flex-row items-center justify-between gap-2">
            <Text variant="label-md">{kind === "CAPITAL_IN" ? s.putInAmountLabel : s.amountLabel}</Text>
            {draft.filled && !editing && draft.text.trim() ? (
              <View className="flex-row items-center gap-1" testID="biz-filled">
                <Check size={16} strokeWidth={1.75} color={colour("income")} />
                <Text variant="label-md" className="text-pp-income">
                  {s.filledFromWords}
                </Text>
              </View>
            ) : null}
          </View>
          {/* A problem is the error border and the words under it on the field's own background (owner, 29 Dec 2026: the dark red fill was too heavy). */}
          <View className={`h-14 justify-center rounded-pp-md bg-pp-surface px-3.5 ${amountProblem ? "border-2 border-pp-error" : "border border-pp-input-border"}`} testID="biz-amount-box">
            <TextInput
              value={draft.filled && !editing ? grouped(form.amountText) : form.amountText}
              onChangeText={(amountText) => patch({ amountText })}
              keyboardType="decimal-pad"
              accessibilityLabel={kind === "CAPITAL_IN" ? s.putInAmountLabel : s.amountLabel}
              accessibilityHint={amountProblem ?? undefined}
              className="text-headline-lg"
              style={{ fontFamily: FAMILY.bold, color: colour("ink"), padding: 0 }}
              testID="biz-amount"
            />
          </View>
          {amountProblem ? (
            <Text variant="body-sm" className="mt-1 text-pp-error" accessibilityLiveRegion="polite" testID="biz-amount-problem">
              {amountProblem}
            </Text>
          ) : null}
        </View>

        {kind === "SALE" ? (
          <ChoiceChips
            label={s.whatSold}
            options={itemChips.map((i) => ({ key: i, label: i }))}
            selected={itemChips.find((i) => sameItem(i, form.note)) ?? null}
            onPick={pickNote}
            testID="biz-item"
            extra={newItem === null ? <Chip label={s.newItem} icon={Plus} outlined onPress={() => setNewItem("")} testID="biz-new-item" /> : null}
          />
        ) : null}
        {kind === "SALE" && newItem !== null ? (
          <View className="flex-row items-end gap-2">
            <View className="flex-1">
              <TextField
                label={s.newItemLabel}
                value={newItem}
                onChangeText={(t) => setNewItem(t.slice(0, 30))}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={() => {
                  if (newItem.trim()) patch({ note: newItem.trim() });
                  setNewItem(null);
                }}
                testID="biz-new-item-text"
              />
            </View>
            <Button
              variant="tonal"
              label={s.newItemAdd}
              disabled={!newItem.trim()}
              onPress={() => {
                patch({ note: newItem.trim() });
                setNewItem(null);
              }}
              testID="biz-new-item-add"
            />
          </View>
        ) : null}

        {kind === "COST" ? (
          <View accessibilityRole="radiogroup" accessibilityLabel={s.costFor}>
            <Text variant="label-md" className="mb-1.5">
              {s.costFor}
            </Text>
            <View className="-mx-1 flex-row flex-wrap">
              {COST_TILE_ORDER.map((c: BusinessCategory) => (
                <View key={c} className="w-1/4 p-1">
                  <CostTile
                    category={c}
                    label={s.costNames[c]}
                    selected={form.category === c}
                    warn={problem === "category"}
                    onPick={(category) => {
                      patch({ category });
                      setProblem(null);
                    }}
                  />
                </View>
              ))}
            </View>
            {problem === "category" ? (
              <Text variant="body-sm" className="mt-1 text-pp-warning" accessibilityLiveRegion="polite" testID="biz-cat-problem">
                {s.costPick}
              </Text>
            ) : null}
          </View>
        ) : null}
        {kind === "COST" && form.category ? (
          COST_OF_GOODS.has(form.category) ? (
            <InfoBox lead={s.cogsLead} testID="biz-cogs">
              {s.cogsBody}
            </InfoBox>
          ) : (
            <InfoBox lead={s.runningLead} testID="biz-running">
              {s.runningBody}
            </InfoBox>
          )
        ) : null}

        {kind === "CAPITAL_IN" ? (
          <>
            <ChoiceChips label={s.sourceLabel} options={s.sources.map((x) => ({ key: x, label: x }))} selected={s.sources.find((x) => sameItem(x, form.note)) ?? null} onPick={pickNote} testID="biz-source" />
            <InfoBox lead={s.putInLead} testID="biz-put-in-note">
              {afterThis ? s.putInBody(afterThis) : s.putInBodyPlain}
            </InfoBox>
          </>
        ) : null}

        {kind === "OWNER_DRAW" ? (
          <>
            <ChoiceChips label={s.drawWhyLabel} options={s.drawWhy.map((x) => ({ key: x, label: x }))} selected={s.drawWhy.find((x) => sameItem(x, form.note)) ?? null} onPick={pickNote} testID="biz-why" />
            <View testID="biz-twin">
              <Text variant="label-md" className="mb-1.5">
                {s.drawAlsoTitle}
              </Text>
              <View className="overflow-hidden rounded-pp-lg border border-pp-outline">
                <EntryRow
                  id="twin"
                  title={s.drawTwinTitle}
                  channel={s.drawTwinChannel}
                  time={whenWords}
                  amountKobo={typed.ok ? typed.kobo : 0}
                  type="INCOME"
                  tile={<BusinessTile visual={KIND_VISUALS.SALE} />}
                  lang={lang}
                />
              </View>
            </View>
            <InfoBox testID="biz-draw-note">{s.drawNote}</InfoBox>
          </>
        ) : null}

        {channels}

        {editing ? <TextField label={copy.noteLabel} value={form.note} onChangeText={(note) => patch({ note: note.slice(0, 200) })} testID="biz-note" /> : null}

        <Pressable onPress={pickDay} accessibilityRole="button" accessibilityLabel={`${s.whenLabel}: ${whenWords}. ${s.change}`} className="h-touch flex-row items-center gap-2.5 rounded-pp-md bg-pp-sunken px-3.5 active:bg-pp-outline" testID="biz-when">
          <Calendar size={20} strokeWidth={1.75} color={colour("ink-muted")} />
          <Text variant="label-md" weight="regular" tabular className="flex-1 text-pp-ink" testID="biz-when-words">
            {whenWords}
          </Text>
          <Text variant="label-md" className="text-pp-brand">
            {s.change}
          </Text>
        </Pressable>

        {editing ? (
          <View className="gap-2 pt-1">
            <Button label={s.saveChange} busyLabel={b.saving} busy={saving} onPress={() => void saveChange()} testID="biz-save-change" />
            <Button variant={SHEET_DELETE_VARIANT} label={w.delete} disabled={saving} onPress={() => void remove()} testID="biz-delete" />
          </View>
        ) : (
          <View className="pt-1">
            <Button label={saveLabel} busyLabel={copy.saving} busy={saving} onPress={() => void save()} testID="biz-log" />
            <Text variant="label-sm" weight="regular" className="mt-2 text-center text-pp-ink-subtle">
              {s.onlyYou}
            </Text>
          </View>
        )}
      </ScrollView>
    </Sheet>
  );
}

