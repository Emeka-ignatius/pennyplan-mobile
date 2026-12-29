import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Logo } from "@/components/pp/app-header";
import { Text } from "@/components/ui/text";

/**
 * The system screens (light or dark with the app) (P5-SessionExpired, P5-UpdateRequired, the "someone else used this phone" fallback): the
 * mark at the top, a centred icon, title and body, any content, and the buttons fixed at the bottom.
 */
export function SystemScreen({ icon, title, body, children, footer }: { icon: ReactNode; title: string; body: string; children?: ReactNode; footer: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-pp-canvas" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <StatusBar style="auto" />
      <View className="h-14 justify-center px-4">
        <Logo />
      </View>
      <ScrollView className="flex-1" contentContainerClassName="px-4 pt-4 pb-6">
        <View className="items-center">{icon}</View>
        <Text variant="headline-lg" accessibilityRole="header" className="mt-4 text-center text-pp-ink">
          {title}
        </Text>
        <Text variant="body-md" className="mt-2 text-center text-pp-ink-muted">
          {body}
        </Text>
        {children}
      </ScrollView>
      <View className="gap-1 px-4 pb-6 pt-2">{footer}</View>
    </View>
  );
}
