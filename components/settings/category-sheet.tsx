import { useState } from "react";
import { Pressable, View } from "react-native";

import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { homeCopy } from "@/lib/messages/copy";
import { friendlyError, type Lang } from "@/lib/messages/messages";
import { settingsCopy } from "@/lib/messages/settings-copy";
import type { CategoryKind, ManagedCategory, NewCategory } from "@/lib/queries/settings";

import { nameTaken } from "./settings-logic";

const KINDS: readonly CategoryKind[] = ["EXPENSE", "INCOME"];

interface Draft {
  name: string;
  kind: CategoryKind;
  parentId: string | null;
}

const draftOf = (category: ManagedCategory | null): Draft => ({ name: category?.name ?? "", kind: category?.kind ?? "EXPENSE", parentId: category?.parentId ?? null });

/** What a save sends: a new category (name, kind, where it goes under), or a new name for one of the person's own. */
export type CategorySave = { create: NewCategory } | { rename: { id: string; name: string } };

/**
 * Add a category or rename one of your own (the web's CategorySheet): a name, and for a new one what it is for (spending
 * or money in) and, if wanted, which top-level category it goes under (same kind). Closing keeps what was typed
 * (`useSheetDraft`); a save that does not go through keeps the boxes filled and says why.
 */
export function CategorySheet({
  target,
  editing,
  all,
  onClose,
  onSave,
  onRemove,
  lang,
}: {
  /** "new", one of the person's own categories' id, or null when closed */
  target: string | null;
  editing: ManagedCategory | null;
  all: readonly ManagedCategory[];
  onClose: () => void;
  onSave: (save: CategorySave) => Promise<void>;
  onRemove: (category: ManagedCategory) => void;
  lang: Lang;
}) {
  const t = settingsCopy(lang);
  const open = target === "new" || !!editing;
  return (
    <Sheet open={open} onClose={onClose} title={editing ? t.categoryEditTitle : t.categoryAdd} lang={lang} testID="category-sheet">
      {open ? <CategoryForm key={target ?? "closed"} editing={editing} all={all} onSave={onSave} onRemove={onRemove} lang={lang} /> : null}
    </Sheet>
  );
}

function CategoryForm({ editing, all, onSave, onRemove, lang }: { editing: ManagedCategory | null; all: readonly ManagedCategory[]; onSave: (save: CategorySave) => Promise<void>; onRemove: (category: ManagedCategory) => void; lang: Lang }) {
  const t = settingsCopy(lang);
  const copy = homeCopy(lang);
  const [draft, setDraft, clearDraft] = useSheetDraft<Draft>(`settings-category:${editing?.id ?? "new"}`, () => draftOf(editing));
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // a category sits under a top-level one of the same kind (one level deep)
  const parents = all.filter((c) => c.kind === draft.kind && c.parentId === null);

  async function save() {
    if (saving) return;
    const name = draft.name.trim();
    if (!name) return setProblem(t.categoryNameNeeded);
    if (nameTaken(all.filter((c) => c.kind === (editing?.kind ?? draft.kind)), name, editing?.id)) return setProblem(t.categoryNameTaken);
    setProblem(null);
    setSaving(true);
    try {
      await onSave(editing ? { rename: { id: editing.id, name } } : { create: { name, kind: draft.kind, parentId: draft.parentId } });
      clearDraft();
    } catch (error) {
      const words = friendlyError(error, lang); // what was typed stays in the box
      setProblem(`${words.title}. ${words.body}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View className="gap-4 pb-2 pt-2">
      <TextField label={t.categoryNameLabel} value={draft.name} onChangeText={(name) => setDraft((d) => ({ ...d, name }))} maxLength={60} autoFocus={!editing} testID="category-name" />

      {!editing ? (
        <>
          <View className="gap-2">
            <Text variant="label-md" className="text-pp-ink">
              {t.categoryKindLabel}
            </Text>
            <View className="flex-row gap-2" accessibilityRole="radiogroup" accessibilityLabel={t.categoryKindLabel}>
              {KINDS.map((kind) => {
                const selected = draft.kind === kind;
                return (
                  <Pressable
                    key={kind}
                    onPress={() => setDraft((d) => (d.kind === kind ? d : { ...d, kind, parentId: null }))}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    className={`min-h-touch flex-1 items-center justify-center rounded-pp-md border px-4 ${selected ? "border-pp-brand bg-pp-brand-container dark:border-pp-selected-border dark:bg-pp-navy" : "border-pp-outline bg-pp-surface active:bg-pp-sunken"}`}
                    testID={`category-kind-${kind}`}
                  >
                    <Text variant="label-md" className={selected ? "text-pp-on-brand-container dark:text-pp-on-navy" : "text-pp-ink"}>
                      {t.categoryKinds[kind]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View className="gap-2">
            <Text variant="label-md" className="text-pp-ink">
              {t.categoryUnderLabel}
            </Text>
            <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup" accessibilityLabel={t.categoryUnderLabel}>
              <Chip label={t.categoryUnderNone} selected={draft.parentId === null} onPress={() => setDraft((d) => ({ ...d, parentId: null }))} testID="category-under-none" />
              {parents.map((p) => (
                <Chip key={p.id} label={p.name} selected={draft.parentId === p.id} onPress={() => setDraft((d) => ({ ...d, parentId: p.id }))} testID={`category-under-${p.id}`} />
              ))}
            </View>
          </View>
        </>
      ) : null}

      {problem ? <Notice text={problem} testID="category-problem" /> : null}

      <View className="gap-1">
        <Button label={copy.save} busyLabel={copy.saving} busy={saving} onPress={() => void save()} testID="category-save" />
        {editing ? <Button variant="destructive-ghost" label={t.remove} disabled={saving} onPress={() => onRemove(editing)} testID="category-remove" /> : null}
      </View>
    </View>
  );
}
