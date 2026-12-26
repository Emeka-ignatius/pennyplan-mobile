import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";

/**
 * A segmented switch (DESIGN.md: "Week · Month", the filters sheet's "All · Spent · Received"): a sunken track with the
 * chosen part on white. One part is always chosen. Each part is 40 px inside a 4 px track, so the target is 48 px.
 * Kept in components/activity so Insights and the business screens can use it; a candidate for components/ui.
 */
export interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  testID?: string;
}

export function Segmented<T extends string>({ label, value, options, onChange, testID }: SegmentedProps<T>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row gap-1 rounded-pp-md bg-pp-sunken p-1" testID={testID}>
      {options.map(([key, words]) => {
        const on = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityLabel={words}
            accessibilityState={{ checked: on }}
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => onChange(key)}
            className={`h-10 flex-1 items-center justify-center rounded-pp-sm ${on ? "bg-pp-surface shadow-pp-2" : "active:bg-pp-outline"}`}
            testID={testID ? `${testID}-${key}` : undefined}
          >
            <Text variant="label-md" className={on ? "text-pp-ink" : "text-pp-ink-muted"} numberOfLines={1}>
              {words}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
