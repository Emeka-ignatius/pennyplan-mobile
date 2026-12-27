import { watchWidgetSession } from "@/lib/widget/session-watch";

/**
 * Expo Router's door for every link that opens the app. A share into PennyPlan (expo-sharing's `pennyplan://expo-sharing`)
 * and the home-screen widget's taps go to `/incoming`; every other link (the email sign-in link, …) passes through
 * untouched. The logic and its tests live in lib/share/incoming.ts.
 *
 * The router loads this file once as the app starts, so it also starts the widget's sign-out watch: the figure leaves
 * the widget when the person signs out, the session ends, or someone else signs in (lib/widget/session-watch.ts).
 */
watchWidgetSession();

export { redirectSystemPath } from "@/lib/share/incoming";
