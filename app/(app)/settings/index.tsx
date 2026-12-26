import { View } from "react-native";

import { PlaceholderScreen } from "@/components/shell/placeholder-screen";
import { Button } from "@/components/ui/button";
import { useSignOut } from "@/lib/auth/use-sign-out";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { settingsCopyEnglish } from "@/lib/messages/settings-copy";

/**
 * Placeholder until the Settings agent builds P5-Settings. It already carries "Sign out" (`useSignOut` from
 * lib/auth/use-sign-out.ts), so the whole sign-in loop can be tried end to end.
 */
export default function Settings() {
  const { signOut, busy } = useSignOut();
  return (
    <View className="flex-1 bg-pp-canvas">
      <PlaceholderScreen area={homeCopyEnglish.navSettings} owner="Settings agent" />
      <View className="px-4 pb-10">
        <Button variant="secondary" label={settingsCopyEnglish.signOut} busy={busy} onPress={() => void signOut()} testID="settings-sign-out" />
      </View>
    </View>
  );
}
