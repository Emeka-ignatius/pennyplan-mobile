import * as Notifications from "expo-notifications";

/**
 * When the animated splash intro (P1-Splash) may play. Pure module state, so the rules are tested without a phone.
 *
 * - Once per cold start, and only when the app opened on "/" (the launcher icon). A link that opened the app (the email
 *   sign-in link `/sign-in/confirm`, a share or a widget tap through `/incoming`) starts on another path, so it never
 *   waits behind the intro. A notification tap that started the app also skips it (`checkNotificationOpen`).
 * - Reduced motion: no intro at all (the splash draws its final frame and the app moves on as soon as it is ready).
 * - The app moves on when BOTH the intro is done (`INTRO_MS`) and the gate knows where to go; a tap ends it early.
 *
 * Read-only towards push: this only asks expo-notifications whether a tap started the app; lib/push still opens it.
 */

/** When the intro counts as done and the app may move on (the trust line is nearly settled). */
export const INTRO_MS = 1900;
/** When the last part of the intro (the trust line) has fully settled. */
export const INTRO_TOTAL_MS = 2250;

let firstPath: string | null = null;
let decided: boolean | null = null;
let finished = false;
let openedByNotification = false;
const cancelListeners = new Set<() => void>();

/** The root layout passes every path it shows; only the first one (what opened the app) is kept. */
export function noteFirstPath(path: string): void {
  if (firstPath === null) firstPath = path;
}

/** Asks once, as the app starts, whether a notification tap opened it; if so, a playing intro ends at once. */
export function checkNotificationOpen(): void {
  void Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      if (response) notifyOpenedByNotification();
    })
    .catch(() => undefined);
}

/** A notification tap opened the app: no intro, and one already playing stops. */
export function notifyOpenedByNotification(): void {
  openedByNotification = true;
  cancelListeners.forEach((l) => l());
}

/** Should "/" play the intro? Decided once per process (the same answer for a re-render), false once it has run. */
export function shouldPlayIntro(reducedMotion: boolean): boolean {
  if (finished) return false;
  if (decided === null) decided = !reducedMotion && !openedByNotification && (firstPath === null || firstPath === "/");
  return decided;
}

/** The intro ran (to the end, skipped by a tap, or cut short by a link): never again in this process. */
export function markIntroFinished(): void {
  finished = true;
}

/** Called when something outside (a notification tap) cuts the intro short. Returns the unsubscribe. */
export function onIntroCancel(listener: () => void): () => void {
  cancelListeners.add(listener);
  return () => void cancelListeners.delete(listener);
}

/** Tests only: a fresh cold start. */
export function __resetIntroForTests(): void {
  firstPath = null;
  decided = null;
  finished = false;
  openedByNotification = false;
  cancelListeners.clear();
}
