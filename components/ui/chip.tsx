import { memo } from "react";
import { Pressable, type PressableProps } from "react-native";

import { usePalette } from "@/theme/palette";
import { spacing } from "@/theme/tokens";

import type { LucideIcon } from "./icons";
import { CHIP_HIT_TARGET } from "./pending-decisions";
import { Text } from "./text";

/**
 * DESIGN.md chip / filter chip: 36 px, fully round, sunken grey; selected is navy with white words. The look stays
 * 36 px, and `hitSlop` makes the touch area 48 px tall (SPEC 13.1 item 10). Keep at least 8 px between chips
 * (`gap-2`) so the grown areas don't overlap.
 */
const CHIP_PX = parseInt(spacing.chip, 10);
/** how far the touch area reaches past the 36 px chip, above and below */
export const CHIP_SLOP_Y = Math.max(0, (CHIP_HIT_TARGET - CHIP_PX) / 2);
const SLOP = { top: CHIP_SLOP_Y, bottom: CHIP_SLOP_Y, left: 4, right: 4 };

export interface ChipProps extends Omit<PressableProps, "children" | "style"> {
  label: string;
  selected?: boolean;
  icon?: LucideIcon;
  /** the "More filters" chip has a hairline so it reads as a button, not a filter */
  outlined?: boolean;
  className?: string;
}

export const Chip = memo(function Chip({ label, selected = false, icon: Icon, outlined = false, className, accessibilityLabel, ...rest }: ChipProps) {
  const { colour } = usePalette();
  return (
    <Pressable
      {...rest}
      hitSlop={SLOP}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      className={`h-chip flex-row items-center gap-1.5 rounded-full px-3 ${selected ? `bg-pp-navy border ${outlined ? "border-pp-outline dark:border-pp-selected-border" : "border-pp-selected-border"}` : `bg-pp-sunken active:bg-pp-outline border ${outlined ? "border-pp-outline" : "border-transparent dark:border-pp-outline"}`} ${className ?? ""}`}
    >
      {Icon ? <Icon size={16} strokeWidth={1.75} color={colour(selected ? "on-navy" : "ink")} /> : null}
      <Text variant="label-md" className={selected ? "text-pp-on-navy" : "text-pp-ink"} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
});
