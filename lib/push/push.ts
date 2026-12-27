import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

import { getPhone } from "@/lib/auth/phone";
import { getUserId } from "@/lib/auth/session";
import type { Lang } from "@/lib/messages/messages";
import { pushCopy } from "@/lib/messages-native/push-copy";
import { currentAppVersion } from "@/lib/queries/app-version";
import { registerPushDevice, unregisterPushDevice } from "@/lib/queries/push";

import { LOG_SPEND_ACTION, LOG_SPEND_CATEGORY } from "./routing";
import { clearRegistered, installId, isTurnedOff, readRegistered, saveRegistered, setTurnedOff } from "./store";

/**
 * Push on this phone (M9, decision D6: Expo's push service, which hands Android notices to Firebase). STRICT: the push
 * token and the install id are personal data (lib/push/CLAUDE.md). Nothing here logs them, throws them, or puts them in
 * a query key.
 *
 * - The Android channel `reminders` (the one the API sends to) and the `log-spend` category exist before any token is
 *   asked for (`ensureChannels`).
 * - `syncPush` registers this phone with PUT /v1/push/devices only when it should and only when something changed:
 *   a build with an EAS project, this person's claimed phone, notifications allowed, not turned off here, and a token,
 *   install or app version different from the last one sent. It never asks for permission: only a tap does (`turnOn`).
 * - `unregisterForSignOut` is given to lib/auth (`setPushUnregister`): sign-out calls it while the session still works.
 */

/** The Android channel the API sends to (`ANDROID_CHANNEL_ID` in the API's expo-pusher.ts). */
export const REMINDERS_CHANNEL = "reminders";
/** Sign-out never waits longer than this for the push service on a weak signal. */
export const UNREGISTER_TIMEOUT_MS = 5000;

/** The EAS project id the token belongs to. Missing until the owner runs `eas init` (a calm no-op until then). */
export function projectId(): string | null {
  const id = Constants.easConfig?.projectId ?? (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  return typeof id === "string" && id.length > 0 ? id : null;
}

let warnedNoProject = false;
function noProjectReason(): void {
  if (!__DEV__ || warnedNoProject) return;
  warnedNoProject = true;
  // Development only, and never a token: say why reminders are not registering.
  console.info("[push] No EAS project id (expo.extra.eas.projectId). Run `eas init` to set one; until then this phone is not registered for reminders.");
}

/** The Android channel and the "Log a spend" button. Safe to repeat (it renames the channel in the person's language). */
export async function ensureChannels(lang: Lang = "EN"): Promise<void> {
  const w = pushCopy(lang);
  try {
    await Notifications.setNotificationChannelAsync(REMINDERS_CHANNEL, {
      name: w.channelName,
      description: w.channelDescription,
      importance: AndroidImportance.DEFAULT,
    });
  } catch {
    // the phone said no to a channel: notices then use the default one
  }
  try {
    await Notifications.setNotificationCategoryAsync(LOG_SPEND_CATEGORY, [{ identifier: LOG_SPEND_ACTION, buttonTitle: w.logSpendAction, options: { opensAppToForeground: true } }]);
  } catch {
    // the button is a nicety; a tap on the notice still opens quick add
  }
}

export type Permission = "undetermined" | "granted" | "denied";
export interface PermissionInfo {
  status: Permission;
  /** false once Android will not show the question again: only the phone's settings can turn it on */
  canAskAgain: boolean;
}

export async function readPermission(): Promise<PermissionInfo> {
  try {
    const p = await Notifications.getPermissionsAsync();
    const status: Permission = p.granted || p.status === "granted" ? "granted" : p.status === "denied" ? "denied" : "undetermined";
    return { status, canAskAgain: p.canAskAgain !== false };
  } catch {
    return { status: "undetermined", canAskAgain: true };
  }
}

/** The person whose phone this is right now: signed in AND the diary claimed for them, or null. */
export function claimedUser(): string | null {
  const userId = getUserId();
  const phone = getPhone();
  return userId && phone.claim === "ok" && phone.userId === userId ? userId : null;
}

export type SyncOutcome = "registered" | "unchanged" | "no-project" | "not-signed-in" | "off" | "no-permission" | "no-token" | "offline" | "problem" | "unregistered";

// One run at a time, in order: a token change and a sign-in at the same moment never send twice.
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(step: () => Promise<T>): Promise<T> => {
  const run = queue.then(step, step);
  queue = run.catch(() => undefined);
  return run;
};

/**
 * Registers this phone for `userId` when it should (see the file note). `force` sends even when nothing changed (the
 * phone's push service handed out a new token). Never throws.
 */
export function syncPush(userId: string, { lang = "EN", force = false }: { lang?: Lang; force?: boolean } = {}): Promise<SyncOutcome> {
  return serial(async (): Promise<SyncOutcome> => {
    try {
      const project = projectId();
      if (!project) {
        noProjectReason();
        return "no-project";
      }
      if (claimedUser() !== userId) return "not-signed-in";
      if (await isTurnedOff(userId)) {
        // Turned off here: make sure the API forgets this phone (again if the last try had no signal).
        const kept = await readRegistered();
        if (!kept) return "off";
        if (kept.userId === userId) await unregisterPushDevice(kept.deviceId);
        await clearRegistered();
        return "unregistered";
      }
      if ((await readPermission()).status !== "granted") return "no-permission";
      await ensureChannels(lang); // before any token, as Android 13 needs
      let token: string;
      try {
        token = (await Notifications.getExpoPushTokenAsync({ projectId: project })).data;
      } catch {
        return "no-token"; // no Google Play services, no signal to Expo: tried again on the next start or token change
      }
      const deviceId = await installId();
      const appVersion = currentAppVersion();
      const kept = await readRegistered();
      if (!force && kept && kept.userId === userId && kept.token === token && kept.deviceId === deviceId && kept.appVersion === appVersion) return "unchanged";
      if (claimedUser() !== userId) return "not-signed-in"; // signed out while we waited
      await registerPushDevice({ token, provider: "EXPO", platform: Platform.OS === "ios" ? "IOS" : "ANDROID", deviceId, ...(appVersion ? { appVersion } : {}) });
      await saveRegistered({ userId, token, deviceId, appVersion });
      return "registered";
    } catch (error) {
      return (error as { offline?: boolean } | null)?.offline ? "offline" : "problem";
    }
  });
}

export type TurnOnOutcome = "on" | "later" | "blocked" | "not-ready" | "problem";

/**
 * "Reminders on this phone" switched on, from a tap: the ONLY place the app asks Android for permission. Asks only
 * when Android still will; after a no, it says how to turn it on in the phone's settings.
 */
export async function turnOn(userId: string, lang: Lang = "EN"): Promise<TurnOnOutcome> {
  if (!projectId()) {
    noProjectReason();
    return "not-ready";
  }
  await setTurnedOff(userId, false);
  await ensureChannels(lang); // the channel exists before the question (Android 13)
  let permission = await readPermission();
  if (permission.status !== "granted" && permission.canAskAgain) {
    try {
      await Notifications.requestPermissionsAsync();
    } catch {
      // read again below
    }
    permission = await readPermission();
  }
  if (permission.status !== "granted") return "blocked";
  const outcome = await syncPush(userId, { lang, force: true });
  if (outcome === "registered" || outcome === "unchanged") return "on";
  if (outcome === "offline" || outcome === "no-token") return "later";
  return "problem";
}

/** "Reminders on this phone" switched off: remembered on the phone, and the API forgets this phone (now, or next time). */
export async function turnOff(userId: string): Promise<"off" | "later"> {
  await setTurnedOff(userId, true);
  const outcome = await syncPush(userId);
  return outcome === "offline" || outcome === "problem" ? "later" : "off";
}

/**
 * For lib/auth's sign-out (`setPushUnregister`): tell the API to stop notices to this install while the session still
 * works. Never throws and never waits more than `UNREGISTER_TIMEOUT_MS`; the local record is cleared either way, so
 * the next person to sign in registers afresh (and the API moves the token to them).
 */
export async function unregisterForSignOut(): Promise<void> {
  const kept = await readRegistered();
  await clearRegistered();
  if (!kept) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, UNREGISTER_TIMEOUT_MS);
  });
  try {
    await Promise.race([unregisterPushDevice(kept.deviceId).catch(() => undefined), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** After the account was deleted: the API already removed this phone with the account, so only forget it here. */
export const forgetPushLocally = (): Promise<void> => clearRegistered();

/** The phone's own state for Settings › Reminders. */
export interface PhonePushState {
  ready: boolean;
  permission: PermissionInfo;
  /** this person turned it off here */
  off: boolean;
}

export async function readPhonePush(userId: string | null): Promise<PhonePushState> {
  const [permission, off] = await Promise.all([readPermission(), userId ? isTurnedOff(userId) : Promise.resolve(false)]);
  return { ready: projectId() !== null, permission, off };
}
