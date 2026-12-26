import { Text, View } from "react-native";

import { homeCopyEnglish } from "@/lib/messages/copy";

/**
 * Placeholder route (M0). It only proves the scaffold works: NativeWind classes from the PennyPlan tokens, and words
 * from `lib/messages`. The real Home is built in M7 from its artboard.
 */
export default function Index() {
  return (
    <View className="flex-1 items-center justify-center bg-pp-canvas px-gutter">
      <Text className="text-headline-md text-pp-ink">{homeCopyEnglish.hello(null)}</Text>
      <Text className="mt-2 text-body-md text-pp-ink-muted">{homeCopyEnglish.allSaved}</Text>
    </View>
  );
}
