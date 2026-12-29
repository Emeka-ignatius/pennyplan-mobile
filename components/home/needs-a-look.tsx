import { memo } from "react";
import { View } from "react-native";

import { refusedReason } from "@/components/phone/refused";
import { Button } from "@/components/ui/button";
import { TriangleAlert } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { phoneCopy } from "@/lib/messages-native/phone-copy";
import { formatNaira } from "@/lib/money";
import type { RefusedEntry } from "@/lib/queries/on-this-phone";
import { usePalette } from "@/theme/palette";

/**
 * Entries the server could not take, the twin of the web's Home card (`needs-a-look.tsx`): amber "Check this" (DESIGN.md
 * `TriangleAlert`, warning tokens; never red), "1 entry needs a look", a calm line that nothing is lost, then each entry with
 * the reason in our own words and "Fix it", which opens the entry to change it. Nothing here removes an entry. Draws nothing
 * when nothing was refused, so it goes by itself once the fix is sent.
 */
export interface NeedsALookProps {
  items: RefusedEntry[];
  onFix: (entryId: string) => void;
  lang?: Lang;
}

export const NeedsALook = memo(function NeedsALook({ items, onFix, lang = "EN" }: NeedsALookProps) {
  const { colour } = usePalette();
  if (items.length === 0) return null;
  const copy = homeCopy(lang);
  const words = phoneCopy(lang);
  return (
    <View accessibilityLiveRegion="polite" className="gap-3 rounded-pp-lg border border-pp-warning bg-pp-warning-container p-4" testID="needs-a-look">
      <View className="flex-row items-center gap-2">
        <TriangleAlert size={20} strokeWidth={1.75} color={colour("warning")} />
        <Text variant="label-lg" accessibilityRole="header" className="flex-1 text-pp-ink">
          {copy.needLook(items.length)}
        </Text>
      </View>
      <Text variant="body-sm" className="text-pp-ink-muted">
        {words.keptIntro}
      </Text>
      {items.map(({ entry, ...item }) => {
        const amount = formatNaira(entry.amountKobo);
        return (
          <View key={`${item.queue}-${item.seq}`} className="gap-2" testID={`needs-a-look-${entry.id}`}>
            <Text variant="body-md" className="text-pp-ink">
              <Text variant="body-md" weight="semibold" tabular className="text-pp-ink">
                {entry.type === "INCOME" ? words.receivedLine(amount) : words.spentLine(amount)}
              </Text>
              {` · ${refusedReason(item, lang)}`}
            </Text>
            <Button label={words.fixIt} accessibilityLabel={words.fixLabel(amount)} variant="tonal" onPress={() => onFix(entry.id)} testID={`needs-a-look-fix-${entry.id}`} />
          </View>
        );
      })}
    </View>
  );
});
