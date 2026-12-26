import type { ErrorBoundaryProps } from "expo-router";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { friendlyError } from "@/lib/messages/messages";

/**
 * Expo Router's error screen for a route that threw while drawing (export it as `ErrorBoundary` from a layout or a
 * screen). Plain words from lib/messages and one "Try again". Unsent entries are never touched by this.
 */
export function RouteError({ error, retry }: ErrorBoundaryProps) {
  const words = friendlyError(error);
  return (
    <View className="flex-1 justify-center bg-pp-canvas px-6">
      <Text variant="headline-md" className="text-pp-ink">
        {words.title}
      </Text>
      <Text variant="body-md" className="mt-2 text-pp-ink-muted">
        {words.body}
      </Text>
      <Button className="mt-6" label={homeCopyEnglish.tryAgain} onPress={() => void retry()} />
    </View>
  );
}
