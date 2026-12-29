import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";

import { CategoryTile } from "@/components/pp/category-tile";
import { ChannelBadge } from "@/components/pp/channel-badge";
import { Button } from "@/components/ui/button";
import { CircleCheckBig, CloudOff, Pencil, Trash2, TriangleAlert } from "@/components/ui/icons";
import { SHEET_DELETE_VARIANT } from "@/components/ui/pending-decisions";
import { Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { isDrawTwin } from "@/lib/business/business-fields";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { activityCopy } from "@/lib/messages-native/activity-copy";
import { phoneCopy } from "@/lib/messages-native/phone-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";
import { formatNaira } from "@/lib/money";
import { usePalette } from "@/theme/palette";

import { whenLabel } from "./format";

/**
 * Entry detail (P3-EntryDetail): a sheet over the list with the amount, what it was, where, when, how it was logged and
 * whether it has reached the server. Delete is a red-worded ghost button (SPEC 13.1 item 11) followed by the Undo
 * toast, never "Are you sure?"; Edit is the one orange action.
 *
 * The personal side of a business withdrawal is shown but has no Edit or Delete (it follows the withdrawal).
 *
 * An entry the server could not take says so (amber "Check this", never red), with the reason in our own words, and its
 * orange action reads "Fix it" (it opens the same edit sheet).
 */
export interface EntryDetailSheetProps {
  open: boolean;
  entry: LocalEntry | null;
  title: string;
  categoryName: string | null;
  channelName: string | null;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  deleting?: boolean;
  /** why the server could not take this entry, already in our own words (`refusedReason`), or null */
  needsLook?: string | null;
  lang?: Lang;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="min-h-9 flex-row items-center justify-between gap-3 py-1.5">
      <Text variant="body-sm" className="text-pp-ink-muted">
        {label}
      </Text>
      <View className="shrink flex-row items-center gap-1.5">{children}</View>
    </View>
  );
}

export function EntryDetailSheet({ open, entry, title, categoryName, channelName, onClose, onEdit, onDelete, deleting = false, needsLook = null, lang = "EN" }: EntryDetailSheetProps) {
  const { colour } = usePalette();
  const copy = homeCopy(lang);
  const words = activityCopy(lang);
  const fix = phoneCopy(lang);
  const income = entry?.type === "INCOME";
  const amount = entry ? formatNaira(entry.amountKobo) : "";
  const twin = entry ? isDrawTwin(entry) : false;

  return (
    <Sheet open={open && entry !== null} onClose={onClose} title={title} lang={lang} testID="entry-detail">
      {entry ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="pb-1">
          <View className="flex-row items-center gap-3">
            <CategoryTile categoryId={entry.categoryId} type={entry.type} />
            <Text variant="body-sm" className="flex-1 text-pp-ink-muted" numberOfLines={1}>
              {categoryName ?? copy.noCategory}
            </Text>
          </View>
          <Text variant="amount-hero" className={`mt-3 ${income ? "text-pp-income" : "text-pp-ink"}`} testID="detail-amount">
            {income ? `+${amount}` : amount}
          </Text>
          <Text variant="body-sm" className="text-pp-ink-muted">
            {income ? copy.received : copy.spent}
          </Text>

          <View className="mt-3">
            <Row label={words.rowCategory}>
              <Text variant="label-lg" numberOfLines={1}>
                {categoryName ?? copy.noCategory}
              </Text>
            </Row>
            <Row label={words.rowChannel}>{channelName ? <ChannelBadge name={channelName} /> : <Text variant="label-lg">{words.noChannel}</Text>}</Row>
            <Row label={words.rowWhen}>
              <Text variant="label-lg" tabular numberOfLines={1}>
                {whenLabel(entry.occurredAt, words, copy.periodToday)}
              </Text>
            </Row>
            {entry.note ? (
              <Row label={words.rowNote}>
                <Text variant="label-lg" numberOfLines={2} className="shrink text-right">
                  {entry.note}
                </Text>
              </Row>
            ) : null}
            <Row label={words.rowLoggedBy}>
              <Text variant="label-lg">{words.sources[entry.source] ?? words.sources.MANUAL}</Text>
            </Row>
            <Row label={words.rowSync}>
              {needsLook ? (
                <TriangleAlert size={18} strokeWidth={1.75} color={colour("warning")} />
              ) : entry.synced ? (
                <CircleCheckBig size={18} strokeWidth={1.75} color={colour("income")} />
              ) : (
                <CloudOff size={18} strokeWidth={1.75} color={colour("ink-subtle")} />
              )}
              <Text variant="label-lg" numberOfLines={2} className="shrink" testID="detail-sync">
                {needsLook ? fix.syncNeedsLook : entry.synced ? words.syncDone : words.syncWaiting}
              </Text>
            </Row>
          </View>

          {needsLook ? (
            <View className="mt-2 flex-row gap-2 rounded-pp-md border border-pp-warning bg-pp-warning-container p-3" testID="detail-needs-look">
              <TriangleAlert size={18} strokeWidth={1.75} color={colour("warning")} />
              <Text variant="body-sm" className="flex-1 text-pp-ink">
                {`${needsLook} ${fix.keptIntro}`}
              </Text>
            </View>
          ) : null}

          <Text variant="body-sm" className="mt-2 text-pp-ink-subtle">
            {twin ? words.twinNote : entry.debtId ? `${words.debtNote} ${words.trustLine}` : words.trustLine}
          </Text>

          {twin ? null : (
            <View className="mt-4 flex-row gap-3">
              <View className="flex-1">
                <Button label={copy.delete} variant={SHEET_DELETE_VARIANT} icon={Trash2} onPress={onDelete} busy={deleting} disabled={deleting} className="h-control border border-pp-outline" testID="detail-delete" />
              </View>
              <View className="flex-1">
                <Button label={needsLook ? fix.fixIt : copy.edit} icon={Pencil} onPress={onEdit} disabled={deleting} testID="detail-edit" />
              </View>
            </View>
          )}
        </ScrollView>
      ) : null}
    </Sheet>
  );
}
