import { memo } from "react";
import { Pressable, View } from "react-native";

import { usePalette } from "@/theme/palette";

import { Check } from "./icons";

/**
 * An on/off switch, drawn as on the Reminders artboard: a 52 × 32 track, orange with a white knob and a tick when on,
 * grey-outlined with a small grey knob when off, inside a
 * 48 px touch area. No animation (nothing to wait for on a slow phone). The label comes from the row it sits in:
 * pass `accessibilityLabel` with the row's words.
 */
export interface SwitchProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
  testID?: string;
}

export const Switch = memo(function Switch({ value, onValueChange, accessibilityLabel, disabled = false, testID }: SwitchProps) {
  const { colour } = usePalette();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      className={`h-touch w-16 items-center justify-center ${disabled ? "opacity-40" : ""}`}
      testID={testID}
    >
      {value ? (
        <View className="h-8 w-control items-end justify-center rounded-full bg-pp-brand px-1">
          <View className="h-6 w-6 items-center justify-center rounded-full bg-pp-surface">
            <Check size={14} strokeWidth={2.5} color={colour("brand")} />
          </View>
        </View>
      ) : (
        <View className="h-8 w-control items-start justify-center rounded-full border-2 border-pp-ink-subtle bg-pp-sunken px-1">
          <View className="h-4 w-4 rounded-full bg-pp-ink-subtle" />
        </View>
      )}
    </Pressable>
  );
});
