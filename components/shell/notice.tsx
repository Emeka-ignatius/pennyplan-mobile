import { View } from "react-native";

import { Text } from "@/components/ui/text";

/**
 * A calm, plain-words notice on a first-run screen (the web's sign-in "Problem" box): amber container, ink words, read
 * out by a screen reader when it appears. Never red: nothing here is an alarm.
 */
export function Notice({ text, testID }: { text: string; testID?: string }) {
  return (
    <View className="rounded-pp-md bg-pp-warning-container p-3" accessibilityLiveRegion="polite" testID={testID}>
      <Text variant="body-sm" className="text-pp-ink">
        {text}
      </Text>
    </View>
  );
}
