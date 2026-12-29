import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { CategoryTile } from "@/components/pp/category-tile";
import { ChannelBadge } from "@/components/pp/channel-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Pencil, TriangleAlert, Undo2 } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { addCopy } from "@/lib/messages-native/add-copy";
import { captureCopy } from "@/lib/messages-native/capture-copy";
import { formatNaira } from "@/lib/money";
import type { AccountInfo, CategoryInfo } from "@/lib/queries/add-lists";
import { usePalette } from "@/theme/palette";

import type { AddDraft } from "./add-logic";
import { CategoryChips, ChannelChips, SheetNote } from "./parts";

type Row = "category" | "channel" | "when" | "note";

export interface ConfirmCardProps {
  draft: AddDraft;
  onChange: (changes: Partial<AddDraft>) => void;
  onSave: () => void;
  onEdit: () => void;
  onUndo: () => void;
  saving: boolean;
  categories: CategoryInfo[];
  accounts: AccountInfo[];
  nameOf: (id: string | null) => string | null;
  lang: Lang;
}

/**
 * DESIGN.md Confirm Card (P2-Confirm): every captured entry lands as the same card, whatever the way in. Amount and
 * category on top; then Category, Paid with, When and Note as rows, each tappable to change in place. A field the reader
 * was unsure of is outlined amber with "Check this" (DESIGN.md "Failed parse"). Save (primary), Edit, Undo.
 * Nothing is saved until Save; "Undo" puts the reading away and keeps the words the person typed or pasted.
 */
export function ConfirmCard({ draft, onChange, onSave, onEdit, onUndo, saving, categories, accounts, nameOf, lang }: ConfirmCardProps) {
  const copy = homeCopy(lang);
  const words = addCopy(lang);
  const [open, setOpen] = useState<Row | null>(null);
  const toggle = (row: Row) => setOpen((r) => (r === row ? null : row));
  const categoryName = nameOf(draft.categoryId);
  const account = accounts.find((a) => a.id === draft.accountId) ?? null;
  const noAmount = draft.amountKobo === null;
  const ofType = categories.filter((c) => c.kind === draft.type);

  return (
    <View testID="confirm-card">
      {draft.heard ? (
        <Text variant="body-sm" className="mb-2 text-pp-ink-muted" numberOfLines={3} testID="confirm-heard">
          {draft.source === "VOICE" ? captureCopy(lang).weHeard(draft.heard) : words.weRead(draft.heard)}
        </Text>
      ) : null}
      {draft.offline ? <SheetNote testID="confirm-offline">{copy.offlineDraft}</SheetNote> : null}
      {draft.reasons.length > 0 ? (
        <SheetNote testID="confirm-reasons">
          <Text variant="label-md" className="text-pp-ink">
            {copy.checkThis}
          </Text>
          {draft.reasons.map((r) => (
            <Text key={r} variant="body-sm" className="text-pp-ink">
              {`• ${r}`}
            </Text>
          ))}
        </SheetNote>
      ) : null}

      <Card className="mt-2">
        <View className="flex-row items-center gap-3">
          <CategoryTile categoryId={draft.categoryId} type={draft.type} size={48} />
          <View className="flex-1">
            <Text variant="headline-lg" tabular className={noAmount ? "text-pp-warning" : draft.type === "INCOME" ? "text-pp-income" : "text-pp-ink"} testID="confirm-amount">
              {noAmount ? words.addAmount : draft.type === "INCOME" ? `+${formatNaira(draft.amountKobo!)}` : formatNaira(draft.amountKobo!)}
            </Text>
            <Text variant="body-md" className="mt-0.5 text-pp-ink-muted" numberOfLines={1}>
              {categoryName ?? copy.noCategory}
            </Text>
          </View>
        </View>

        <View className="mt-3">
          <CardRow label={copy.categoryLabel} value={categoryName ?? copy.noCategory} onPress={() => toggle("category")} a11y={words.changeRow(copy.categoryLabel)} divided testID="confirm-row-category" />
          {open === "category" ? (
            <CategoryChips categories={ofType} type={draft.type} selectedId={draft.categoryId} onPick={(id) => { onChange({ categoryId: id }); setOpen(null); }} label={copy.chooseCategory} wrap />
          ) : null}

          <CardRow
            label={draft.type === "INCOME" ? words.receivedIn : words.paidWith}
            value={account ? <ChannelBadge name={account.name} onSurface={draft.accountGuessed ? "sunken" : "surface"} /> : words.noChannel}
            check={draft.accountGuessed ? { label: copy.checkThis, help: words.usedLast } : null}
            onPress={() => toggle("channel")}
            a11y={words.changeRow(draft.type === "INCOME" ? words.receivedIn : words.paidWith)}
            testID="confirm-row-channel"
          />
          {open === "channel" ? (
            <ChannelChips accounts={accounts} selectedId={draft.accountId} onPick={(id) => { onChange({ accountId: id, accountGuessed: false }); setOpen(null); }} label={words.paidWith} />
          ) : null}

          <CardRow label={copy.whenLabel} value={whenWords(draft.when, copy)} onPress={() => toggle("when")} a11y={words.changeRow(copy.whenLabel)} testID="confirm-row-when" />
          {open === "when" ? (
            <View className="mt-2 flex-row gap-2">
              <Chip label={copy.dateToday} selected={draft.when === "today"} onPress={() => { onChange({ when: "today" }); setOpen(null); }} testID="confirm-when-today" />
              <Chip label={copy.dateYesterday} selected={draft.when === "yesterday"} onPress={() => { onChange({ when: "yesterday" }); setOpen(null); }} testID="confirm-when-yesterday" />
            </View>
          ) : null}

          <CardRow label={words.noteRow} value={draft.note || words.noNote} onPress={() => toggle("note")} a11y={words.changeRow(words.noteRow)} divided testID="confirm-row-note" />
          {open === "note" ? <TextField label={copy.noteLabel} value={draft.note} onChangeText={(note) => onChange({ note })} maxLength={200} className="mt-2" testID="confirm-note" /> : null}
        </View>
      </Card>

      <Button label={copy.save} busyLabel={copy.saving} busy={saving} disabled={noAmount} onPress={onSave} className="mt-3" testID="confirm-save" />
      <View className="mt-2 flex-row gap-2">
        <View className="flex-1">
          <Button variant="ghost" label={copy.edit} icon={Pencil} disabled={saving} onPress={onEdit} className="border border-pp-outline-strong" testID="confirm-edit" />
        </View>
        <View className="flex-1">
          <Button variant="ghost" label={copy.undo} icon={Undo2} disabled={saving} onPress={onUndo} testID="confirm-undo" />
        </View>
      </View>
    </View>
  );
}

const whenWords = (when: AddDraft["when"], copy: ReturnType<typeof homeCopy>) => {
  if (when === "today") return copy.dateToday;
  if (when === "yesterday") return copy.dateYesterday;
  const [y, m, d] = when.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
};

function CardRow({
  label,
  value,
  check = null,
  onPress,
  a11y,
  divided = false,
  testID,
}: {
  label: string;
  value: ReactNode;
  check?: { label: string; help: string } | null;
  onPress: () => void;
  a11y: string;
  divided?: boolean;
  testID: string;
}) {
  const { colour } = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${a11y}${typeof value === "string" ? `, ${value}` : ""}${check ? `, ${check.label}` : ""}`}
      testID={testID}
      className={`min-h-14 flex-row items-center gap-3 px-3 ${check ? "my-1 rounded-pp-md border-2 border-pp-warning bg-pp-warning-container py-2" : divided ? "border-t border-pp-outline" : ""} active:bg-pp-sunken`}
    >
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center justify-between">
          <Text variant="label-sm" className="text-pp-ink-muted">
            {label}
          </Text>
          {check ? (
            <View className="flex-row items-center gap-1" testID={`${testID}-check`}>
              <TriangleAlert size={14} strokeWidth={2} color={colour("warning")} />
              <Text variant="label-sm" weight="bold" className="text-pp-warning">
                {check.label}
              </Text>
            </View>
          ) : null}
        </View>
        {typeof value === "string" ? (
          <Text variant="body-md" weight="semibold" className="mt-0.5" numberOfLines={2}>
            {value}
          </Text>
        ) : (
          <View className="mt-0.5">{value}</View>
        )}
        {check ? (
          <Text variant="body-sm" className="mt-1 text-pp-ink-muted">
            {check.help}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
