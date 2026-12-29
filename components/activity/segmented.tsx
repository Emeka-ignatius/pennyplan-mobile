import { Pressable, StyleSheet, View } from "react-native";

import { Text } from "@/components/ui/text";

/**
 * A segmented switch (DESIGN.md: "Week · Month", the filters sheet's "All · Spent · Received"): a sunken track with the
 * chosen part on white (navy with a 1px `selected-border` in dark). One part is always chosen. Each part is 40 px inside a 4 px track, so the target is 48 px.
 * Kept in components/activity so Insights and the business screens can use it; a candidate for components/ui.
 *
 * The white "chosen" card is its own View, shown or not. Never toggle `shadow-*` (or the selected border) in the Pressable's className: NativeWind
 * re-creates a component whose shadow class appears after the first draw, and that crashed every screen using this
 * switch on a real phone ("Couldn't find a LinkingContext context") when a person tapped "This month".
 */
export interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  /**
   * "navy" (B1-AddSale's "What kind of entry", the business switch): 48 px parts in a 2 px track, the chosen one navy with white
   * words in both themes. Default: the white chosen card.
   */
  tone?: "white" | "navy";
  testID?: string;
}

export function Segmented<T extends string>({ label, value, options, onChange, tone = "white", testID }: SegmentedProps<T>) {
  const navy = tone === "navy";
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className={navy ? "flex-row gap-0.5 rounded-pp-md bg-pp-sunken p-0.5" : "flex-row gap-1 rounded-pp-md bg-pp-sunken p-1"} testID={testID}>
      {options.map(([key, words]) => {
        const on = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityLabel={words}
            accessibilityState={{ checked: on }}
            hitSlop={navy ? undefined : { top: 4, bottom: 4 }}
            onPress={() => onChange(key)}
            className={navy ? "h-touch flex-1 items-center justify-center rounded-pp-md px-1 active:bg-pp-outline" : "h-10 flex-1 items-center justify-center rounded-pp-sm active:bg-pp-outline"}
            testID={testID ? `${testID}-${key}` : undefined}
          >
            {on && navy ? <View pointerEvents="none" style={StyleSheet.absoluteFill} className="rounded-pp-md border border-pp-selected-border bg-pp-hero dark:bg-pp-navy" testID={testID ? `${testID}-${key}-chosen` : undefined} /> : null}
            {on && !navy ? <View pointerEvents="none" style={StyleSheet.absoluteFill} className="rounded-pp-sm border border-pp-selected-border bg-pp-surface shadow-pp-2 dark:bg-pp-navy" testID={testID ? `${testID}-${key}-chosen` : undefined} /> : null}
            <Text variant="label-md" className={on ? (navy ? "text-pp-on-hero" : "text-pp-ink dark:text-pp-on-navy") : "text-pp-ink-muted"} numberOfLines={1}>
              {words}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
