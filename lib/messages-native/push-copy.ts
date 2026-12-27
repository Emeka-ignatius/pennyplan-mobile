import type { Lang } from "@/lib/messages/messages";

/**
 * Words for notifications on this phone (M9) that the web's copy doesn't have: the Android channel, the "Log a spend"
 * button on the daily reminder, and the "Reminders on this phone" row in Settings › Reminders. The notices' own words
 * come from the API (`lockScreenText`), never from here: the phone never builds a notice's text, and nothing here may
 * carry an amount, a percentage or a name (push-copy.test.ts). Pidgin lines are a first pass and need a native
 * speaker's review before launch. Mobile-only for now: each line is to move to the web's copy later.
 */
export interface PushCopy {
  /** Android › Settings › Apps › PennyPlan › Notifications: the channel's name and its one line */
  channelName: string;
  channelDescription: string;
  /** the button under the daily reminder (category `log-spend`) */
  logSpendAction: string;
  /** the Settings › Reminders row */
  rowTitle: string;
  rowOn: string;
  rowOff: string;
  /** asked once and said no, Android won't show the question again: how to turn it on */
  rowBlocked: string;
  openSettings: string;
  /** a build with no push set up (development only) */
  rowNotReady: string;
  /** the per-kind switch can't be used until the row is on */
  turnOnFirst: string;
  turningOn: string;
  onToast: string;
  offToast: string;
  /** turned on, but the phone could not reach PennyPlan to say so: it tries again by itself */
  laterToast: string;
  /** "Send me a test notification" under the row (only while it is on), and the one calm line that follows */
  testButton: string;
  testSending: string;
  testSent: string;
  /** the API knows no phone of theirs with notifications allowed */
  testNoPhone: string;
  /** push is not switched on at PennyPlan's end */
  testNotSetUp: string;
  /** the phone's push service has forgotten this install */
  testGone: string;
  testCouldNotSend: string;
  /** a test was sent a moment ago */
  testTooSoon: string;
  testOffline: string;
}

const EN: PushCopy = {
  channelName: "Reminders",
  channelDescription: "Your daily reminder to log, and alerts you chose in PennyPlan.",
  logSpendAction: "Log a spend",
  rowTitle: "Reminders on this phone",
  rowOn: "This phone shows your reminders.",
  rowOff: "Turn on to see your reminders on this phone.",
  rowBlocked: "Notifications are off for PennyPlan on this phone. To turn them on, open your phone's settings, tap Notifications, then allow them.",
  openSettings: "Open phone settings",
  rowNotReady: "Reminders on this phone are not ready in this version of the app yet.",
  turnOnFirst: "Turn on reminders on this phone first.",
  turningOn: "Turning on…",
  onToast: "Reminders are on for this phone",
  offToast: "Reminders are off for this phone",
  laterToast: "Turned on. It will finish when you are back online.",
  testButton: "Send me a test notification",
  testSending: "Sending…",
  testSent: "A test notification is on its way to this phone. It can take a moment to arrive.",
  testNoPhone: "Notifications are not on for this phone yet. Turn Reminders on this phone off and on again, then send another test.",
  testNotSetUp: "Reminders on phones are not ready on our side yet. Please try again later.",
  testGone: "This phone has stopped getting notifications from PennyPlan. Turn Reminders on this phone off and on again, then send another test.",
  testCouldNotSend: "We couldn't send the test just now. Please try again later.",
  testTooSoon: "A test was just sent. Wait a minute, then try again.",
  testOffline: "You need the internet to send a test. Try again when you are back online.",
};

const PCM: PushCopy = {
  channelName: "Reminders",
  channelDescription: "Your everyday reminder to write wetin you spend, and the alerts wey you choose for PennyPlan.",
  logSpendAction: "Write wetin you spend",
  rowTitle: "Reminders for this phone",
  rowOn: "This phone dey show your reminders.",
  rowOff: "On am make you dey see your reminders for this phone.",
  rowBlocked: "Notifications dey off for PennyPlan for this phone. To on am, open your phone settings, tap Notifications, then allow am.",
  openSettings: "Open phone settings",
  rowNotReady: "Reminders for this phone never ready for this version of the app.",
  turnOnFirst: "On reminders for this phone first.",
  turningOn: "E dey on…",
  onToast: "Reminders don on for this phone",
  offToast: "Reminders don off for this phone",
  laterToast: "E don on. E go finish when network come back.",
  testButton: "Send me test notification",
  testSending: "E dey send…",
  testSent: "Test notification dey come for this phone. E fit take small time before e land.",
  testNoPhone: "Notifications never on for this phone. Off Reminders for this phone, on am again, then send another test.",
  testNotSetUp: "Reminders for phone never ready for our side. Abeg try again later.",
  testGone: "This phone don stop to dey get notifications from PennyPlan. Off Reminders for this phone, on am again, then send another test.",
  testCouldNotSend: "We no fit send the test now. Abeg try again later.",
  testTooSoon: "We just send one test. Wait small, then try again.",
  testOffline: "You need network to send test. Try again when network come back.",
};

export const pushCopy = (lang: Lang): PushCopy => (lang === "PCM" ? PCM : EN);
export const pushCopyEnglish = EN;
