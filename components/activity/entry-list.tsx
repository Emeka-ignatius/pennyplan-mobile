import { memo, useCallback, useMemo, type ReactElement } from "react";
import { SectionList, View } from "react-native";

import { EntryRow } from "@/components/pp/entry-row";
import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/messages/messages";
import type { LocalEntry } from "@/lib/offline-sync/db";
import { formatNaira } from "@/lib/money";

import type { DayGroup } from "./filters";
import { timeLabel } from "./format";

/**
 * The day-grouped list (Activity artboard): a sticky heading per day ("Today · ₦6,300", money in on the right in green),
 * then that day's rows in one white card. A `SectionList`, so a long diary draws only what is on screen (2 GB phones).
 *
 * Reusable: the business Activity can pass its own groups, titles and channel names. Rows never show a minus sign or
 * red; an entry still on the phone shows the calm cloud-off mark (`synced: false`).
 */
export interface EntryListProps {
  groups: DayGroup[];
  dayTitle: (group: DayGroup) => string;
  /** "+₦20,000 in" for a day with money in, or null */
  dayIn: (group: DayGroup) => string | null;
  entryTitle: (entry: LocalEntry) => string;
  channelName: (entry: LocalEntry) => string | null;
  onOpen: (id: string) => void;
  header?: ReactElement | null;
  footer?: ReactElement | null;
  empty?: ReactElement | null;
  lang?: Lang;
  /** hide category tiles (business entries have no personal category) */
  showTile?: boolean;
  /** entries the server could not take (their own mark, not the calm waiting one) */
  refusedIds?: ReadonlySet<string>;
}

interface Section {
  key: string;
  group: DayGroup;
  data: LocalEntry[];
}

const DayHeading = memo(function DayHeading({ title, income }: { title: string; income: string | null }) {
  return (
    <View className="h-10 flex-row items-center justify-between bg-pp-canvas px-4" accessibilityRole="header">
      <Text variant="label-lg" tabular numberOfLines={1} className="shrink text-pp-ink">
        {title}
      </Text>
      {income ? (
        <Text variant="label-md" tabular className="text-pp-income">
          {income}
        </Text>
      ) : null}
    </View>
  );
});

export function EntryList({ groups, dayTitle, dayIn, entryTitle, channelName, onOpen, header, footer, empty, lang = "EN", showTile = true, refusedIds }: EntryListProps) {
  const sections = useMemo<Section[]>(() => groups.map((g) => ({ key: g.key, group: g, data: g.rows })), [groups]);
  const open = useCallback((id: string) => onOpen(id), [onOpen]);

  return (
    <SectionList
      sections={sections}
      keyExtractor={(e) => e.id}
      extraData={refusedIds}
      stickySectionHeadersEnabled
      keyboardShouldPersistTaps="handled"
      initialNumToRender={12}
      windowSize={7}
      ListHeaderComponent={header ?? undefined}
      ListFooterComponent={footer ?? undefined}
      ListEmptyComponent={empty ?? undefined}
      contentContainerClassName="pb-6"
      renderSectionHeader={({ section }) => <DayHeading title={dayTitle(section.group)} income={dayIn(section.group)} />}
      renderSectionFooter={() => <View className="h-2" />}
      renderItem={({ item, index, section }) => {
        const first = index === 0;
        const last = index === section.data.length - 1;
        return (
          <View className={`mx-4 overflow-hidden border-x border-pp-outline bg-pp-surface ${first ? "rounded-t-pp-lg border-t" : ""} ${last ? "rounded-b-pp-lg border-b" : ""}`}>
            <EntryRow
              id={item.id}
              title={entryTitle(item)}
              channel={channelName(item)}
              time={timeLabel(item.occurredAt)}
              amountKobo={item.amountKobo}
              type={item.type}
              categoryId={item.categoryId}
              pending={!item.synced}
              refused={refusedIds?.has(item.id) ?? false}
              showTile={showTile}
              divided={!first}
              onPress={open}
              lang={lang}
            />
          </View>
        );
      }}
    />
  );
}

/** "+₦20,000 in" when a day had money in. */
export const dayInWords = (group: DayGroup, dayIn: (amount: string) => string) => (group.receivedKobo > 0 ? dayIn(formatNaira(group.receivedKobo)) : null);
