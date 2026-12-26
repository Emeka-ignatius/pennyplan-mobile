import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";

/**
 * The dark first-run screens (sign-in, check your email, setup): the stage backdrop (`pp-stage`, DESIGN.md "Colors") with
 * Deep Blue surfaces on it, white words, light status bar icons, 24 px side padding (as drawn). Content scrolls so a
 * big system font (200%) still fits. Use `tone="stage"` on TextField and the `stage-*` Button variants inside.
 *
 * `progress` draws the setup steps bar ("1 of 4"): pass the words for the count from lib/messages.
 */
export interface StageScreenProps {
  children: ReactNode;
  /** setup progress: current step (1-based), total steps, and the words ("1 of 4") */
  progress?: { step: number; total: number; label: string };
  /** a slot above the progress bar row (e.g. a back button), 56 px tall */
  top?: ReactNode;
  /** fixed at the bottom, outside the scroll (the main button) */
  footer?: ReactNode;
}

export function StageScreen({ children, progress, top, footer }: StageScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-pp-stage" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <StatusBar style="light" />
      {progress || top ? (
        <View className="h-14 flex-row items-center gap-3 px-6">
          {top}
          {progress ? (
            <>
              <View
                className="flex-1 flex-row gap-1.5"
                accessibilityRole="progressbar"
                accessibilityLabel={progress.label}
                accessibilityValue={{ min: 1, max: progress.total, now: progress.step }}
              >
                {Array.from({ length: progress.total }, (_, i) => (
                  <View key={i} className={`h-1 flex-1 rounded-full ${i < progress.step ? "bg-pp-brand-on-dark" : "bg-pp-ink-muted"}`} />
                ))}
              </View>
              <Text variant="label-md" className="text-pp-outline-strong" tabular importantForAccessibility="no">
                {progress.label}
              </Text>
            </>
          ) : null}
        </View>
      ) : null}
      <ScrollView className="flex-1" contentContainerClassName="px-6 pb-6 pt-5" keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View className="px-6 pb-4 pt-2">{footer}</View> : null}
    </View>
  );
}
