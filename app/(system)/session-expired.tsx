import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { SystemScreen } from "@/components/shell/system-screen";
import { Button } from "@/components/ui/button";
import { CloudOff } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { useSession } from "@/lib/auth/session";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { friendlyError } from "@/lib/messages/messages";
import { authCopyEnglish as native } from "@/lib/messages-native/auth-copy";
import { unsyncedCount } from "@/lib/offline-sync/outbox";
import { getDb } from "@/lib/offline-sync/runtime";
import { colour } from "@/theme/colors";

/**
 * P5-SessionExpired: the API no longer accepts this phone's sign-in (a 401, or the sync said "needs-signin"). The
 * outbox is kept; one calm "Sign in" button. After signing in, the sync starts again by itself.
 */
export default function SessionExpired() {
  const session = useSession();
  const email = session.status === "expired" ? session.email : null;
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    let live = true;
    void getDb()
      .then(unsyncedCount)
      .then((n) => live && setWaiting(n))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const words = friendlyError({ status: 401, code: "SESSION_EXPIRED" });

  return (
    <SystemScreen
      icon={<CloudOff size={40} strokeWidth={1.75} color={colour("warning")} />}
      title={words.title}
      body={words.body}
      footer={
        <>
          {email ? (
            <Text variant="body-sm" className="mb-3 text-center text-pp-ink-muted">
              {native.expiredUseEmail(email)}
            </Text>
          ) : null}
          <Button label={homeCopyEnglish.signInAgain} onPress={() => router.push("/sign-in")} testID="expired-sign-in" />
        </>
      }
    >
      {waiting > 0 ? (
        <View className="mt-5 rounded-pp-lg border border-pp-outline bg-pp-surface p-3.5">
          <Text variant="label-md" className="text-pp-ink-muted" testID="expired-waiting">
            {homeCopyEnglish.waitingToSend(waiting)}
          </Text>
        </View>
      ) : null}
    </SystemScreen>
  );
}
