import { View } from "react-native";

import { Text } from "@/components/ui/text";
import { authCopyEnglish } from "@/lib/messages-native/auth-copy";

/**
 * A route that exists so the shell works end to end, until its screen agent fills it. `owner` names who builds it
 * (shown only in development builds).
 */
export function PlaceholderScreen({ area, owner }: { area: string; owner: string }) {
  return (
    <View className="flex-1 items-center justify-center bg-pp-canvas px-6">
      <Text variant="headline-md" className="text-center text-pp-ink">
        {authCopyEnglish.placeholder(area)}
      </Text>
      {__DEV__ ? (
        <Text variant="body-sm" className="mt-2 text-center text-pp-ink-subtle">
          {owner}
        </Text>
      ) : null}
    </View>
  );
}
