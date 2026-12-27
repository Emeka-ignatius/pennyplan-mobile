import { useState } from "react";
import { ScrollView, View } from "react-native";

import { AmountKeypad } from "@/components/pp/amount-keypad";
import { visualFor } from "@/components/pp/category-tile";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { DateField } from "@/components/ui/date-field";
import { dayKey, momentOnDay, todayKey } from "@/components/ui/date-time";
import { CalendarDays } from "@/components/ui/icons";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { digitsToKobo, koboToDigits, pressKey, type KeypadKey } from "@/lib/keypad";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { activityCopy } from "@/lib/messages-native/activity-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";
import type { EntryChanges } from "@/lib/offline-sync/outbox";
import type { AccountInfo, CategoryInfo } from "@/lib/queries/activity";

import { whenLabel } from "./format";

/**
 * Edit entry (P3-EditEntry): the amount on the shared keypad, the category and channel as chips, the day, the note. Saving
 * goes through the outbox (the caller's `onSave` is `saveEntryChange`), so it works offline.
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
  digits: string;
  categoryId: string | null;
  accountId: string | null;
  note: string;
  /** "YYYY-MM-DD", the phone's own calendar */
  day: string;
}

const draftOf = (e: LocalEntry): Draft => ({ digits: koboToDigits(e.amountKobo), categoryId: e.categoryId, accountId: e.accountId, note: e.note ?? "", day: dayKey(new Date(e.occurredAt)) });

function EditForm({ entry, categories, channels, onClose, onSave, lang }: Omit<EditEntrySheetProps, "open" | "entry"> & { entry: LocalEntry; lang: Lang }) {
  const copy = homeCopy(lang);
  const words = activityCopy(lang);
  const [draft, setDraft, clearDraft] = useSheetDraft<Draft>(`edit-entry:${entry.id}`, () => draftOf(entry));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const kobo = digitsToKobo(draft.digits);
  // A debt repayment keeps its category (the server does the same); the category row is not offered.
  const linkedToDebt = Boolean(entry.debtId) && entry.type === "EXPENSE";
  const kinds = categories.filter((c) => c.kind === entry.type);
  // The chosen category first, so it is in view without scrolling.
  const ordered = [...kinds.filter((c) => c.id === draft.categoryId), ...kinds.filter((c) => c.id !== draft.categoryId)];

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
      ...(linkedToDebt ? {} : { categoryId: draft.categoryId }),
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
                icon={visualFor(c.id, entry.type).icon}
                selected={draft.categoryId === c.id}
                onPress={() => setDraft((d) => ({ ...d, categoryId: d.categoryId === c.id ? null : c.id }))}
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
