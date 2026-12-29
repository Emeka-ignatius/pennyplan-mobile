import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import type { LucideIcon } from "@/components/ui/icons";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { SkeletonRows } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { homeCopy } from "@/lib/lang/words";
import { friendlyError, type Lang } from "@/lib/lang/messages";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { useMe } from "@/lib/queries/me";
import { usePalette } from "@/theme/palette";

import { ChevronLeft } from "./icons";
import { appLang } from "./settings-logic";

/** The person's language for these screens (every language the web offers), from GET /v1/me. English until it answers. */
export const useSettingsLang = (): Lang => appLang(useMe().data?.language);

/** A problem from a write, as one plain toast: what happened, then what to do (friendlyError). */
export function useProblemToast(lang: Lang) {
  const toast = useToast();
  return (error: unknown) => {
    const words = friendlyError(error, lang);
    toast.show({ message: `${words.title}. ${words.body}`, aboveNav: false });
  };
}

/**
 * Every Settings page (P5-* artboards): a 56 px white header with a back arrow and the title, then the page scrolling
 * on the canvas. Settings sits above the tabs, so it draws its own header (not AppHeader) and no bottom nav.
 */
export function SettingsPage({ title, lang, children, testID }: { title: string; lang: Lang; children: ReactNode; testID?: string }) {
  const { colour } = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-pp-canvas" testID={testID}>
      <View className="border-b border-pp-outline bg-pp-surface" style={{ paddingTop: insets.top }}>
        <View className="h-14 flex-row items-center gap-1 pl-1 pr-4">
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            accessibilityRole="button"
            accessibilityLabel={settingsNativeCopy(lang).back}
            className="h-touch w-touch items-center justify-center rounded-pp-md active:bg-pp-sunken"
            testID="settings-back"
          >
            <ChevronLeft size={24} strokeWidth={1.75} color={colour("ink")} />
          </Pressable>
          <Text variant="title-md" accessibilityRole="header" numberOfLines={1} className="flex-1 text-pp-ink">
            {title}
          </Text>
        </View>
      </View>
      <ScrollView className="flex-1" contentContainerClassName="px-4 pt-4" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}

/** An overline heading over a group of rows ("YOUR MONEY"). */
export function SectionTitle({ text }: { text: string }) {
  return (
    <Text variant="overline" accessibilityRole="header" className="mb-1.5 ml-1 mt-4 text-pp-ink-muted">
      {text}
    </Text>
  );
}

/** A page still reading: quiet grey rows, read out as "Loading". */
export function PageLoading({ lang }: { lang: Lang }) {
  return (
    <Card variant="list" className="py-2" testID="settings-loading">
      <SkeletonRows count={4} lang={lang} />
    </Card>
  );
}

/**
 * A page could not be read: what happened, kindly, and one button. Offline reads as a calm state (friendlyError's
 * offline words), never an alarm.
 */
export function ReadProblem({ error, lang, onRetry, retrying }: { error: unknown; lang: Lang; onRetry: () => void; retrying: boolean }) {
  const words = friendlyError(error, lang);
  const copy = homeCopy(lang);
  return (
    <Card className="gap-3" testID="settings-read-problem">
      <View accessibilityLiveRegion="polite">
        <Text variant="title-md" className="text-pp-ink">
          {words.title}
        </Text>
        <Text variant="body-md" className="mt-1 text-pp-ink-muted">
          {words.body}
        </Text>
      </View>
      <Button variant="secondary" label={copy.tryAgain} busy={retrying} onPress={onRetry} testID="settings-retry" />
    </Card>
  );
}

/**
 * A row with an on/off switch (Reminders and Privacy artboards): the title, a hint that may wrap (ListRow keeps its
 * line to one, and these hints are full sentences), an optional note under it, and the switch on the right.
 */
export function SwitchRow({ title, hint, note, value, onValueChange, disabled, divided, testID }: { title: string; hint?: string; note?: string; value: boolean; onValueChange: (next: boolean) => void; disabled?: boolean; divided?: boolean; testID?: string }) {
  return (
    <View className={`flex-row items-center gap-2 py-3 pl-3.5 pr-1.5 ${divided ? "border-t border-pp-outline" : ""}`} testID={testID}>
      <View className="min-w-0 flex-1">
        <Text variant="body-md" weight="semibold" className="text-pp-ink">
          {title}
        </Text>
        {hint ? (
          <Text variant="body-sm" className="mt-0.5 text-pp-ink-muted">
            {hint}
          </Text>
        ) : null}
        {note ? (
          <Text variant="body-sm" className="mt-1 text-pp-ink-subtle">
            {note}
          </Text>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onValueChange} accessibilityLabel={title} disabled={disabled} testID={testID ? `${testID}-switch` : undefined} />
    </View>
  );
}

/** "Remind me at  [8:00 pm]" (Reminders artboard): an icon, the words, and a 48 px sunken button with the time. */
export function TimeRow({ icon: Icon, label, time, onPress, disabled, divided = true, testID }: { icon?: LucideIcon; label: string; time: string; onPress: () => void; disabled?: boolean; divided?: boolean; testID?: string }) {
  const { colour } = usePalette();
  return (
    <View className={`min-h-14 flex-row items-center gap-3 py-1 pl-3.5 pr-2 ${divided ? "border-t border-pp-outline" : ""}`}>
      {Icon ? <Icon size={22} strokeWidth={1.75} color={colour("ink-muted")} /> : null}
      <Text variant="body-md" className="flex-1 text-pp-ink">
        {label}
      </Text>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${time}`}
        accessibilityState={{ disabled }}
        className={`h-touch justify-center rounded-pp-md bg-pp-sunken px-3.5 active:bg-pp-outline ${disabled ? "opacity-40" : ""}`}
        testID={testID}
      >
        <Text variant="label-lg" tabular className="text-pp-ink">
          {time}
        </Text>
      </Pressable>
    </View>
  );
}
