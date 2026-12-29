import * as Notifications from "expo-notifications";

import { setPushUnregister } from "@/lib/auth/sign-out";
import type { Lang } from "@/lib/lang";

import { claimedUser, ensureChannels, syncPush, unregisterForSignOut } from "./push";
import { hrefForNotification, type PushHref } from "./routing";

/**
 * What runs once when the app starts (the root layout, `usePushWork`), before anyone may be signed in:
 * - notices that arrive while the app is open show as a banner and in the list (no badge counts)
 * - sign-out gets its push hook (`setPushUnregister`), called while the session still works
 * - the Android channel and the "Log a spend" button are made, before any token is asked for
 * - a new token from the phone's push service is sent again (for the person whose phone it is now)
 * - a tap on a notice (with the app open, or the tap that started it) is passed to `onTap` with where it should go
 * Returns the stop function: every listener removed, the hook taken back. Nothing is left running.
 */
export function startPush(onTap: (href: PushHref) => void, lang: () => Lang = () => "EN"): () => void {
  let live = true;
  const seen = new Set<string>();
  const tapped = (response: Notifications.NotificationResponse | null) => {
    if (!live || !response) return;
    const { request } = response.notification;
    const key = `${request.identifier}|${response.actionIdentifier}`;
    if (seen.has(key)) return; // the cold-start tap can also reach the listener: open it once
    seen.add(key);
    onTap(hrefForNotification(request.content.data, response.actionIdentifier, request.content.categoryIdentifier));
  };

  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  setPushUnregister(unregisterForSignOut);
  void ensureChannels(lang());

  const tokenSub = Notifications.addPushTokenListener(() => {
    const userId = claimedUser();
    if (userId) void syncPush(userId, { lang: lang(), force: true });
  });
  const tapSub = Notifications.addNotificationResponseReceivedListener(tapped);
  void Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      tapped(response);
      if (response) return Notifications.clearLastNotificationResponseAsync();
    })
    .catch(() => undefined);

  return () => {
    live = false;
    tokenSub.remove();
    tapSub.remove();
    setPushUnregister(null);
    Notifications.setNotificationHandler(null);
  };
}
