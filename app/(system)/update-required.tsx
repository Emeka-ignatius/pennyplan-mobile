import { Linking, View } from "react-native";

import { SystemScreen } from "@/components/shell/system-screen";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { authCopyEnglish as native } from "@/lib/messages-native/auth-copy";
import { useAppVersion } from "@/lib/queries/app-version";
import { usePalette } from "@/theme/palette";

/** The app's own store page, if the API's answer is not at hand (it always names the same page). */
const STORE_FALLBACK = "market://details?id=ng.com.pennyplan.app";

/**
 * P5-UpdateRequired: this version is older than the API's minimum. Nothing else opens, and the outbox is never touched:
 * entries wait on the phone and send after the update.
 */
export default function UpdateRequired() {
  const { colour } = usePalette();
  const { storeUrl } = useAppVersion();
  return (
    <SystemScreen
      icon={<RefreshCw size={40} strokeWidth={1.75} color={colour("brand")} />}
      title={native.updateTitle}
      body={native.updateBody}
      footer={<Button label={native.updateButton} onPress={() => void Linking.openURL(storeUrl ?? STORE_FALLBACK)} testID="update-store" />}
    >
      <View className="mt-5 rounded-pp-lg border border-pp-outline bg-pp-surface p-3.5">
        <Text variant="body-md" className="text-pp-ink">
          {native.updateKept}
        </Text>
      </View>
    </SystemScreen>
  );
}
