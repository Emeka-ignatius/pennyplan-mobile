import { Link } from "expo-router";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";
import { homeCopyEnglish } from "@/lib/messages/copy";

/**
 * Placeholder route (M0). It only proves the scaffold works: NativeWind classes from the PennyPlan tokens, and words
 * from `lib/messages`. The real Home is built in M7 from its artboard. In development it links to the component
 * gallery (/dev/gallery).
 */
export default function Index() {
  return (
    <View className="flex-1 items-center justify-center bg-pp-canvas px-gutter">
      <Text variant="headline-md">{homeCopyEnglish.hello(null)}</Text>
      <Text variant="body-md" className="mt-2 text-pp-ink-muted">
        {homeCopyEnglish.allSaved}
      </Text>
      {__DEV__ ? (
        <Link href="/dev/gallery" asChild>
          <Pressable accessibilityRole="link" className="mt-6 min-h-touch justify-center px-4">
            <Text variant="label-lg" className="text-pp-brand">
              /dev/gallery
            </Text>
          </Pressable>
        </Link>
      ) : null}
    </View>
  );
}
