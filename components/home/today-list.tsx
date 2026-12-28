import { memo } from "react";
import { Pressable, View } from "react-native";

import { EntryRow } from "@/components/pp/entry-row";
import { Card } from "@/components/ui/card";
import { SkeletonRows } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { homeNativeCopy } from "@/lib/messages-native/home-copy";
import { formatNaira } from "@/lib/money";
import type { LocalEntry } from "@/lib/offline-sync/db";

import { entryTime, entryTitle } from "./entry-words";

/** DESIGN.md: Home shows the last 5 of today's entries; "See all" opens Activity. */
export const TODAY_ROWS = 5;

export interface TodayListProps {
  entries: LocalEntry[] | undefined;
  loading: boolean;
  nameOf: (categoryId: string | null) => string | null;
  accountName: (accountId: string | null) => string | null;
  /** the entry just saved (the orange edge of P2-Saved) */
  justAddedId?: string | null;
  onSeeAll: () => void;
  onOpenEntry?: (id: string) => void;
  /** entries the server could not take (their own mark) */
  refusedIds?: ReadonlySet<string>;
  lang?: Lang;
  now?: Date;
}

/** "Today · ₦6,300" and today's newest entries, straight from the diary on the phone (works with no signal). */
export const TodayList = memo(function TodayList({ entries, loading, nameOf, accountName, justAddedId, onSeeAll, onOpenEntry, refusedIds, lang = "EN", now }: TodayListProps) {
  const copy = homeCopy(lang);
  const words = homeNativeCopy(lang);
  const list = entries ?? [];
  const spent = list.filter((e) => e.type === "EXPENSE").reduce((sum, e) => sum + e.amountKobo, 0);
  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text variant="title-md" tabular accessibilityRole="header" testID="today-title">
          {copy.dayTotal(copy.dateToday, formatNaira(spent))}
        </Text>
        <Pressable onPress={onSeeAll} accessibilityRole="link" className="min-h-touch justify-center" testID="today-see-all">
          <Text variant="label-md" className="text-pp-brand">
            {copy.seeAll}
          </Text>
        </Pressable>
      </View>
      {loading && !entries ? (
        <Card variant="list">
          <SkeletonRows count={3} lang={lang} />
        </Card>
      ) : list.length === 0 ? (
        <View className="rounded-pp-lg border border-dashed border-pp-outline-strong p-6" testID="today-empty">
          <Text variant="body-md" className="text-center text-pp-ink-muted">
            {copy.emptyList}
          </Text>
        </View>
      ) : (
        <Card variant="list" testID="today-list">
          {list.slice(0, TODAY_ROWS).map((e, i) => {
            const { title, detail } = entryTitle(e, nameOf(e.categoryId), { spent: copy.spent, received: copy.received });
            return (
              <EntryRow
                key={e.id}
                id={e.id}
                title={title}
                detail={detail}
                channel={accountName(e.accountId)}
                time={entryTime(e.occurredAt, words.justNow, now)}
                amountKobo={e.amountKobo}
                type={e.type}
                categoryId={e.categoryId}
                pending={!e.synced}
                refused={refusedIds?.has(e.id) ?? false}
                justAdded={e.id === justAddedId}
                divided={i > 0}
                onPress={onOpenEntry}
                lang={lang}
              />
            );
          })}
        </Card>
      )}
    </View>
  );
});
