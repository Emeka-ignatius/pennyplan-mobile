import { useState } from "react";
import { ScrollView, View } from "react-native";

import { TypeToggle } from "@/components/add/parts";
import { AmountKeypad } from "@/components/pp/amount-keypad";
import { visualFor } from "@/components/pp/category-tile";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { DateField } from "@/components/ui/date-field";
import { dayKey, momentOnDay, todayKey } from "@/components/ui/date-time";
import { CalendarDays, TriangleAlert } from "@/components/ui/icons";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { digitsToKobo, koboToDigits, pressKey, type KeypadKey } from "@/lib/keypad";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { activityCopy } from "@/lib/messages-native/activity-copy";
import { phoneCopy } from "@/lib/messages-native/phone-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";
import type { EntryChanges } from "@/lib/offline-sync/outbox";
import type { AccountInfo, CategoryInfo } from "@/lib/queries/activity";
import { usePalette } from "@/theme/palette";

import { whenLabel } from "./format";

/**
 * Edit entry (P3-EditEntry): Spent / Received (as on the web's entry sheet), the amount on the shared keypad, the category and
 * channel as chips, the day, the note. Saving goes through the outbox (the caller's `onSave` is `saveEntryChange`), so it works
 * offline. Switching Spent / Received keeps the category only if it fits the new kind (the diary checks again).
 *
 * An entry the server could not take opens with the reason on top, in our own words (`needsLook`): saving the fix queues it
 * again (`editEntry` replaces the refused copy), and it sends with the next sync.
 *
 * The day is picked in Android's own date dialog, today or before (never the future, like the web). An entry moved to
 * another day keeps its time of day; the same day sends no new time at all.
 *
 * What was typed is kept as the sheet's draft (`useSheetDraft`, SPEC 13.1 item 9): closing the sheet or a save that
 * could not happen never empties the boxes. An amount with kobo that was not touched is kept exactly as it was.
 */
export interface EditEntrySheetProps {
  open: boolean;
  entry: LocalEntry | null;
  categories: CategoryInfo[];
  channels: AccountInfo[];
  onClose: () => void;
  /** saves on the phone and queues it; throws when that could not happen */
  onSave: (id: string, changes: EntryChanges) => Promise<void>;
  /** why the server could not take this entry, already in our own words (`refusedReason`), or null */
  needsLook?: string | null;
  lang?: Lang;
}

export function EditEntrySheet({ open, entry, onClose, lang = "EN", ...rest }: EditEntrySheetProps) {
  return (
    <Sheet open={open && entry !== null} onClose={onClose} title={homeCopy(lang).editTitle} lang={lang} testID="edit-entry">
      {entry ? <EditForm key={entry.id} entry={entry} onClose={onClose} lang={lang} {...rest} /> : null}
    </Sheet>
  );
}

interface Draft {
  /** Spent / Received; a draft kept from before this was added has none and uses the entry's */
  type?: LocalEntry["type"];
  digits: string;
  categoryId: string | null;
  accountId: string | null;
  note: string;
  /** "YYYY-MM-DD", the phone's own calendar */
  day: string;
}

const draftOf = (e: LocalEntry): Draft => ({ type: e.type, digits: koboToDigits(e.amountKobo), categoryId: e.categoryId, accountId: e.accountId, note: e.note ?? "", day: dayKey(new Date(e.occurredAt)) });

function EditForm({ entry, categories, channels, onClose, onSave, needsLook = null, lang }: Omit<EditEntrySheetProps, "open" | "entry"> & { entry: LocalEntry; lang: Lang }) {
  const { colour } = usePalette();
  const copy = homeCopy(lang);
  const words = activityCopy(lang);
  const fix = phoneCopy(lang);
  const [draft, setDraft, clearDraft] = useSheetDraft<Draft>(`edit-entry:${entry.id}`, () => draftOf(entry));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const kobo = digitsToKobo(draft.digits);
  // A debt repayment keeps its category (the server does the same); the category row is not offered.
  const linkedToDebt = Boolean(entry.debtId) && entry.type === "EXPENSE";
  const type = draft.type ?? entry.type;
  const kindOf = (id: string) => categories.find((c) => c.id === id)?.kind;
  // A category of the other kind is never offered or kept (an expense with an income category is what the server refuses).
  const categoryId = draft.categoryId && kindOf(draft.categoryId) !== undefined && kindOf(draft.categoryId) !== type ? null : draft.categoryId;
  const kinds = categories.filter((c) => c.kind === type);
  const setType = (next: LocalEntry["type"]) => setDraft((d) => ({ ...d, type: next, categoryId: d.categoryId && kindOf(d.categoryId) === next ? d.categoryId : null }));
  // The chosen category first, so it is in view without scrolling.
  const ordered = [...kinds.filter((c) => c.id === categoryId), ...kinds.filter((c) => c.id !== categoryId)];

  const day = draft.day ?? dayKey(new Date(entry.occurredAt));
  const movedDay = day !== dayKey(new Date(entry.occurredAt));
  const shownAt = movedDay ? momentOnDay(entry.occurredAt, day) : entry.occurredAt;

  const press = (key: KeypadKey) => setDraft((d) => ({ ...d, digits: pressKey(d.digits, key) }));

  async function save() {
    if (kobo === null || saving) return;
    setSaving(true);
    setProblem(null);
    const untouched = draft.digits === koboToDigits(entry.amountKobo);
    const changes: EntryChanges = {
      amountKobo: untouched ? entry.amountKobo : kobo,
      accountId: draft.accountId,
      note: draft.note,
      ...(movedDay ? { occurredAt: momentOnDay(entry.occurredAt, day) } : {}),
      ...(linkedToDebt ? {} : { categoryId }),
      ...(type !== entry.type ? { type } : {}),
    };
    try {
      await onSave(entry.id, changes);
      clearDraft();
      onClose();
    } catch {
      // Nothing typed is lost: the draft stays exactly as it is.
      setProblem(words.saveProblem);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-3 pb-1">
      {needsLook ? (
        <View className="flex-row gap-2 rounded-pp-md border border-pp-warning bg-pp-warning-container p-3" testID="edit-needs-look">
          <TriangleAlert size={18} strokeWidth={1.75} color={colour("warning")} />
          <Text variant="body-sm" className="flex-1 text-pp-ink">
            {needsLook}
          </Text>
        </View>
      ) : null}
      {linkedToDebt ? null : <TypeToggle value={type} onChange={setType} labels={{ spent: copy.spent, received: copy.received }} groupLabel={fix.kindLabel} testIDPrefix="edit-type" />}
      <Text variant="label-md" className="text-pp-ink-muted">
        {copy.amountLabel}
      </Text>
      <AmountKeypad digits={draft.digits} onPress={press} lang={lang} />

      {linkedToDebt ? (
        <Text variant="body-sm" className="text-pp-ink-muted">
          {words.debtNote}
        </Text>
      ) : ordered.length > 0 ? (
        <View>
          <Text variant="label-md" className="mb-1 text-pp-ink-muted">
            {copy.categoryLabel}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 py-1.5" keyboardShouldPersistTaps="handled">
            {ordered.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                icon={visualFor(c.id, type).icon}
                selected={categoryId === c.id}
                onPress={() => setDraft((d) => ({ ...d, categoryId: categoryId === c.id ? null : c.id }))}
                testID={`edit-category-${c.id}`}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {channels.length > 0 ? (
        <View>
          <Text variant="label-md" className="mb-1 text-pp-ink-muted">
            {words.rowChannel}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 py-1.5" keyboardShouldPersistTaps="handled">
            {channels.map((a) => (
              <Chip key={a.id} label={a.name} selected={draft.accountId === a.id} onPress={() => setDraft((d) => ({ ...d, accountId: d.accountId === a.id ? null : a.id }))} testID={`edit-channel-${a.id}`} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <DateField
        label={words.rowWhen}
        icon={CalendarDays}
        value={day}
        valueLabel={whenLabel(shownAt, words, copy.periodToday)}
        max={todayKey()}
        onChange={(next) => setDraft((d) => ({ ...d, day: next }))}
        testID="edit-day"
      />

      <TextField label={copy.noteLabel} value={draft.note} onChangeText={(note) => setDraft((d) => ({ ...d, note }))} maxLength={200} testID="edit-note" />

      {problem ? (
        <Text variant="body-sm" className="text-pp-warning" accessibilityLiveRegion="polite" testID="edit-problem">
          {problem}
        </Text>
      ) : kobo === null ? (
        <Text variant="body-sm" className="text-pp-ink-muted" testID="edit-need-amount">
          {words.needAmount}
        </Text>
      ) : null}
      <Button label={words.saveChanges} busyLabel={copy.saving} busy={saving} disabled={kobo === null} onPress={() => void save()} testID="edit-save" />
    </ScrollView>
  );
}
