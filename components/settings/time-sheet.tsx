import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/messages/messages";

import { clockLabel } from "./settings-logic";

/**
 * Picks a clock time from chips, one tap (no time-picker module: the app adds no dependency for this). Used for the
 * daily reminder (8am to 9pm on the hour) and quiet hours (every hour). A time saved elsewhere (19:30 on the web) is
 * among the chips, so looking never loses it. An optional second button ("Use 8pm") sits under the chips.
 */
export function TimeSheet({
  open,
  onClose,
  title,
  hint,
  times,
  current,
  onPick,
  extra,
  lang,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  hint?: string;
  times: readonly string[];
  current: string | null;
  onPick: (time: string) => void;
  extra?: { label: string; onPress: () => void };
  lang: Lang;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title} lang={lang} testID="time-sheet">
      <View className="gap-3 pb-2 pt-1">
        {hint ? (
          <Text variant="body-sm" className="text-pp-ink-muted">
            {hint}
          </Text>
        ) : null}
        <View className="flex-row flex-wrap gap-2">
          {times.map((time) => (
            <Chip key={time} label={clockLabel(time)} selected={time === current} onPress={() => onPick(time)} testID={`time-${time}`} />
          ))}
        </View>
        {extra ? <Button variant="ghost" label={extra.label} onPress={extra.onPress} testID="time-extra" /> : null}
      </View>
    </Sheet>
  );
}
