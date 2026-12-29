import { useState } from "react";
import { Pressable, View } from "react-native";

import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { homeCopy } from "@/lib/messages/copy";
import { friendlyError, type Lang } from "@/lib/messages/messages";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { parseNairaInput } from "@/lib/money";
import type { MoneyPlace, MoneyPlaceInput, MoneyPlaceType } from "@/lib/queries/settings";

import { nameTaken, PLACE_KINDS } from "./settings-logic";

interface Draft {
  name: string;
  type: MoneyPlaceType;
  opening: string;
}

const draftOf = (place: MoneyPlace | null): Draft => ({
  name: place?.name ?? "",
  type: place?.type ?? "WALLET",
  opening: place?.openingBalanceKobo != null ? String(place.openingBalanceKobo / 100) : "",
});

/**
 * Add a place or change one (the web's ChannelSheet): a name, what kind it is, and, if wanted, what the person had when
 * they started (typed by them; PennyPlan never reads a bank). Closing keeps what was typed (`useSheetDraft`); a save
 * that does not go through keeps the boxes filled and says why.
 */
export function PlaceSheet({
  target,
  editing,
  list,
  onClose,
  onSave,
  onRemove,
  lang,
}: {
  /** "new", a place's id, or null when closed */
  target: string | null;
  editing: MoneyPlace | null;
  list: readonly MoneyPlace[];
  onClose: () => void;
  onSave: (input: MoneyPlaceInput, editing: MoneyPlace | null) => Promise<void>;
  onRemove: (place: MoneyPlace) => void;
  lang: Lang;
}) {
  const t = settingsCopy(lang);
  const open = target === "new" || !!editing;
  return (
    <Sheet open={open} onClose={onClose} title={editing ? t.channelsEditTitle : t.channelsAddTitle} lang={lang} testID="place-sheet">
      {open ? <PlaceForm key={target ?? "closed"} editing={editing} list={list} onSave={onSave} onRemove={onRemove} lang={lang} /> : null}
    </Sheet>
  );
}

function PlaceForm({ editing, list, onSave, onRemove, lang }: { editing: MoneyPlace | null; list: readonly MoneyPlace[]; onSave: (input: MoneyPlaceInput, editing: MoneyPlace | null) => Promise<void>; onRemove: (place: MoneyPlace) => void; lang: Lang }) {
  const t = settingsCopy(lang);
  const copy = homeCopy(lang);
  const [draft, setDraft, clearDraft] = useSheetDraft<Draft>(`settings-place:${editing?.id ?? "new"}`, () => draftOf(editing));
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (saving) return;
    const name = draft.name.trim();
    if (!name) return setProblem(t.channelNameNeeded);
    if (nameTaken(list, name, editing?.id)) return setProblem(t.channelNameTaken);
    let openingBalanceKobo: number | null = null;
    if (draft.opening.trim()) {
      const parsed = parseNairaInput(draft.opening);
      if (!parsed.ok) return setProblem({ empty: copy.noAmount, unreadable: copy.amountUnreadable, zero: copy.amountZero, "too-big": copy.amountTooBig }[parsed.reason]);
      openingBalanceKobo = parsed.kobo;
    }
    setProblem(null);
    setSaving(true);
    try {
      await onSave({ name, type: draft.type, openingBalanceKobo }, editing);
      clearDraft();
    } catch (error) {
      const words = friendlyError(error, lang); // what was typed stays in the boxes
      setProblem(`${words.title}. ${words.body}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View className="gap-4 pb-2 pt-2">
      <TextField label={t.channelNameLabel} value={draft.name} onChangeText={(name) => setDraft((d) => ({ ...d, name }))} maxLength={60} autoFocus={!editing} testID="place-name" />

      <View className="gap-2">
        <Text variant="label-md" className="text-pp-ink">
          {t.channelKindLabel}
        </Text>
        <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup" accessibilityLabel={t.channelKindLabel}>
          {PLACE_KINDS.map((kind) => {
            const selected = draft.type === kind;
            return (
              <Pressable
                key={kind}
                onPress={() => setDraft((d) => ({ ...d, type: kind }))}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                className={`min-h-touch items-center justify-center rounded-pp-md border px-4 ${selected ? "border-pp-brand bg-pp-brand-container dark:border-pp-selected-border dark:bg-pp-navy" : "border-pp-outline bg-pp-surface active:bg-pp-sunken"}`}
                testID={`place-kind-${kind}`}
              >
                <Text variant="label-md" className={selected ? "text-pp-on-brand-container dark:text-pp-on-navy" : "text-pp-ink"}>
                  {t.channelKinds[kind]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <TextField label={t.channelOpeningLabel} helper={t.channelOpeningHint} value={draft.opening} onChangeText={(opening) => setDraft((d) => ({ ...d, opening }))} keyboardType="decimal-pad" testID="place-opening" />

      {problem ? <Notice text={problem} testID="place-problem" /> : null}

      <View className="gap-1">
        <Button label={copy.save} busyLabel={copy.saving} busy={saving} onPress={() => void save()} testID="place-save" />
        {editing ? <Button variant="destructive-ghost" label={t.remove} disabled={saving} onPress={() => onRemove(editing)} testID="place-remove" /> : null}
      </View>
    </View>
  );
}
