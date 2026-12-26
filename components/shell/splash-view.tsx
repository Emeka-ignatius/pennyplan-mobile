import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";
import { firstRunCopy } from "@/lib/messages/first-run-copy";
import { signInCopy } from "@/lib/messages/sign-in-copy";
import { authCopyEnglish } from "@/lib/messages-native/auth-copy";

/**
 * P1-Splash: the brand moment while the app reads who is signed in (a few hundred milliseconds). Deep Blue (DESIGN.md:
 * "the splash screen"), the big mark, the tagline, and the trust line at the bottom. Nothing to tap.
 */
export function SplashView() {
  const insets = useSafeAreaInsets();
  return (
    <View
      className="flex-1 items-center justify-center bg-pp-hero px-6"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      accessible
      accessibilityLabel={authCopyEnglish.loading}
      accessibilityRole="progressbar"
    >
      <StatusBar style="light" />
      <View className="items-center gap-6" importantForAccessibility="no-hide-descendants">
        <View className="w-[86px] flex-row flex-wrap gap-1.5">
          <View className="h-10 w-10 rounded-full bg-pp-brand" />
          <View className="h-10 w-10 rounded-full bg-pp-brand" />
          <View className="h-10 w-10 rounded-full bg-pp-brand" />
          <View className="m-[9px] h-[22px] w-[22px] rounded-full bg-pp-on-hero" />
        </View>
        <Text variant="display-lg" weight="regular" className="text-pp-on-hero">
          penny
          <Text variant="display-lg" weight="extrabold" className="text-pp-brand-on-dark">
            plan
          </Text>
        </Text>
        <Text variant="body-md" className="w-[260px] text-center text-pp-outline-strong">
          {firstRunCopy.tagline}
        </Text>
      </View>
      <Text variant="body-sm" className="absolute bottom-10 text-pp-outline-strong" style={{ marginBottom: insets.bottom }}>
        {signInCopy.trust}
      </Text>
    </View>
  );
}
