import { memo, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { CloudOff, TriangleAlert } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/lang/messages";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { formatNaira } from "@/lib/money";
import { usePalette } from "@/theme/palette";

import { CategoryTile, type EntryType } from "./category-tile";
import { ChannelBadge } from "./channel-badge";

/**
 * DESIGN.md entry row (64 px): category tile, title (body-md 600), a quiet sub-line (channel badge + time), the amount on
 * the right (amount-md, tabular). Expenses are ink with no minus sign, never red; income is green with "+". An entry
 * still on the phone shows a small calm cloud-off mark (never red: offline is normal). An entry the server could not take
 * shows the amber "Check this" mark instead (DESIGN.md `TriangleAlert`, warning), so it reads as "needs a look", not "waiting".
 *
 * Memoised: pass stable props (and a stable `onPress`, e.g. from useCallback taking the id) so long lists don't redraw.
 * The caller decides the title and formats the time; the amount always goes through `lib/money.ts`.
 */
export interface EntryRowProps {
  id: string;
  title: string;
  /** a short line beside the time (a note, "8 packs") */
  detail?: string | null;
  /** the channel's name ("OPay", "Cash"); no badge when absent */
  channel?: string | null;
  /** already formatted ("9:40", "Just now") */
  time: string;
  amountKobo: number;
  type: EntryType;
  categoryId?: string | null;
  /** still on the phone, waiting to sync */
  pending?: boolean;
  /** the server could not take it: it needs a look (wins over `pending`) */
  refused?: boolean;
  /** hide the category tile (a business entry has no personal category) */
  showTile?: boolean;
  /** a tile of the screen's own in place of the category tile (the business rows' kind and cost tiles) */
  tile?: ReactNode;
  /** draw the amount as money in (green, "+") or not; by default it follows `type` (a business's money put in is not a sale) */
  moneyIn?: boolean;
  /** draw the 4 px orange edge of a row that was just added (Saved artboard) */
  justAdded?: boolean;
  divided?: boolean;
  onPress?: (id: string) => void;
  lang?: Lang;
}

export const EntryRow = memo(function EntryRow({
  id,
  title,
  detail,
  channel,
  time,
  amountKobo,
  type,
  categoryId,
  pending = false,
  refused = false,
  showTile = true,
  tile,
  moneyIn,
  justAdded = false,
  divided = false,
  onPress,
  lang = "EN",
}: EntryRowProps) {
  const { colour } = usePalette();
  const words = uiCopy(lang);
  const amount = formatNaira(amountKobo);
  const income = moneyIn ?? type === "INCOME";
  const spoken = [(type === "INCOME" ? words.spokenReceived : words.spokenSpent)(amount, title), detail, channel, time, refused ? words.entryNeedsLook : pending ? words.entryWaiting : null].filter(Boolean).join(", ");
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={spoken}
      disabled={!onPress}
      onPress={onPress ? () => onPress(id) : undefined}
      className={`min-h-row flex-row items-center gap-3 bg-pp-surface px-3.5 py-2.5 active:bg-pp-sunken ${divided ? "border-t border-pp-outline" : ""} ${justAdded ? "border-l-4 border-l-pp-brand" : ""}`}
      testID={`entry-${id}`}
    >
      {tile ?? (showTile ? <CategoryTile categoryId={categoryId} type={type} /> : null)}
      <View className="min-w-0 flex-1">
        <Text variant="body-md" weight="semibold" numberOfLines={1}>
          {title}
        </Text>
        <View className="mt-0.5 flex-row items-center gap-1.5">
          {channel ? <ChannelBadge name={channel} /> : null}
          <Text variant="body-sm" className="shrink text-pp-ink-subtle" numberOfLines={1}>
            {detail ? `${detail} · ${time}` : time}
          </Text>
          {refused ? (
            <View testID="entry-refused">
              <TriangleAlert size={14} strokeWidth={2} color={colour("warning")} />
            </View>
          ) : pending ? (
            <View testID="entry-pending">
              <CloudOff size={14} strokeWidth={1.75} color={colour("ink-subtle")} />
            </View>
          ) : null}
        </View>
      </View>
      <Text variant="amount-md" className={income ? "text-pp-income" : "text-pp-ink"} testID="entry-amount">
        {income ? `+${amount}` : amount}
      </Text>
    </Pressable>
  );
});
