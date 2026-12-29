import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CloudOff, type LucideIcon } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { debtsNativeCopy } from "@/lib/messages-native/debts-copy";
import { usePalette } from "@/theme/palette";

import { ChevronLeft } from "./icons";

/** Back: to the screen before, or to Budgets when the page was opened from a link. */
export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/budgets"));

/**
 * A My Debts page (P4-Debts, P4-DebtDetail): a 56 px white header with a back arrow, the title and an optional action on the
 * right, then the page scrolling on the canvas. Debts sit above the tabs (`app/(app)/debts/`), so they draw their own header
 * and no bottom nav. `footer` stays at the bottom edge (the "Record a payment" button).
 */
export function DebtsPage({ title, lang, children, action, footer, testID }: { title: string; lang: Lang; children: ReactNode; action?: { icon: LucideIcon; label: string; onPress: () => void; testID?: string }; footer?: ReactNode; testID?: string }) {
  const { colour } = usePalette();
  const insets = useSafeAreaInsets();
  const Icon = action?.icon;
  return (
    <View className="flex-1 bg-pp-canvas" testID={testID}>
      <View className="border-b border-pp-outline bg-pp-surface" style={{ paddingTop: insets.top }}>
        <View className="h-14 flex-row items-center gap-1 px-1">
          <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel={homeCopy(lang).back} className="h-touch w-touch items-center justify-center rounded-pp-md active:bg-pp-sunken" testID="debts-back">
            <ChevronLeft size={24} strokeWidth={1.75} color={colour("ink")} />
          </Pressable>
          <Text variant="title-md" accessibilityRole="header" numberOfLines={1} className="flex-1 text-pp-ink">
            {title}
          </Text>
          {action && Icon ? (
            <Pressable onPress={action.onPress} accessibilityRole="button" accessibilityLabel={action.label} className="h-touch w-touch items-center justify-center rounded-pp-md active:bg-pp-sunken" testID={action.testID}>
              <Icon size={24} strokeWidth={1.75} color={colour("ink")} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 px-4 pt-4" contentContainerStyle={{ paddingBottom: (footer ? 16 : insets.bottom) + 24 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? (
        <View className="border-t border-pp-outline bg-pp-surface px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

/** The calm "saved on your phone, waiting to send" mark (DESIGN.md: unsynced rows show a small cloud-off icon). */
export function WaitingMark({ lang, testID = "debt-waiting" }: { lang: Lang; testID?: string }) {
  const { colour } = usePalette();
  return (
    <View accessible accessibilityLabel={debtsNativeCopy(lang).waiting} testID={testID}>
      <CloudOff size={16} strokeWidth={1.75} color={colour("ink-subtle")} />
    </View>
  );
}

/** The round initial beside a name (decorative: the name is always written next to it). */
export function Initial({ name }: { name: string }) {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" className="h-10 w-10 items-center justify-center rounded-full bg-pp-brand-container">
      <Text variant="label-lg" className="text-pp-on-brand-container">
        {name.trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

/** The trust line under every debt screen. */
export function TrustLine({ text }: { text: string }) {
  return (
    <Text variant="body-sm" className="text-center text-pp-ink-subtle">
      {text}
    </Text>
  );
}
