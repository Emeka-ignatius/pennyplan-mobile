import type { Lang } from "@/lib/messages/messages";

/**
 * Speak, Receipt and the one-tap Paste (P2-AddSpeak, P2-AddReceipt, the Penny Bar): words the web's `lib/messages`
 * doesn't have yet. What the web already says ("Speak", "Done", "Listening… 0:04", "Reading what you said…", "Take a
 * photo", "Reading your receipt…", the receipt hint, "Paste", the clipboard line, the AI question) comes from `homeCopy`,
 * and the API's problems (nothing heard, receipt unreadable, today's limit) from `friendlyError`.
 * Mobile-only for now: each line is to move to the web's `lib/messages`.
 * Pidgin lines are a first pass and need a native speaker's review before launch.
 */
export interface CaptureCopy {
  /** above the Confirm Card after a voice note */
  weHeard: (text: string) => string;
  /** Speak, before the first tap */
  speakIdle: string;
  /** the mic button, read by a screen reader */
  speakStart: string;
  speakStop: string;
  /** stop recording and throw it away */
  cancel: string;
  /** under the mic (P2-AddSpeak) */
  recordingNotKept: string;
  /** under "Reading your receipt…" (P2-AddReceipt) */
  photoNotKept: string;
  /** the picker button (the phone's picker offers photos only) */
  choosePhoto: string;
  /** a permission the person said no to this time: they can be asked again on their next tap */
  micAsk: string;
  cameraAsk: string;
  /** Android won't ask again: it must be turned on in the phone's settings */
  micOff: string;
  cameraOff: string;
  openSettings: string;
  /** every Speak / Receipt problem offers this way out */
  typeInstead: string;
  /** no signal: the recording or photo couldn't be read, and nothing was kept half-done */
  offlineRead: string;
  /** the read took too long (3G) */
  slowRead: string;
  /** the microphone or camera would not start */
  micTrouble: string;
  cameraTrouble: string;
  /** the AI choice could not be recorded */
  consentNotSaved: string;
  /** one-tap Paste found nothing to paste */
  pasteEmpty: string;
  /** the Penny Bar's paste button, read by a screen reader */
  pasteAlert: string;
}

const EN: CaptureCopy = {
  weHeard: (text) => `We heard: “${text}”`,
  speakIdle: "Tap the mic and say what you spent, like “bus 300 yesterday”.",
  speakStart: "Speak your spend",
  speakStop: "Stop listening",
  cancel: "Cancel",
  recordingNotKept: "Your recording is read, then deleted. We don't keep it.",
  photoNotKept: "This takes a few seconds. We delete the photo once it is read.",
  choosePhoto: "Choose a photo",
  micAsk: "PennyPlan needs the microphone to hear you. Tap the mic to allow it, or type it instead.",
  cameraAsk: "PennyPlan needs the camera to take the photo. Tap Take a photo to allow it, or choose a photo instead.",
  micOff: "The microphone is off for PennyPlan. Turn it on in your phone's settings, or type it instead.",
  cameraOff: "The camera is off for PennyPlan. Turn it on in your phone's settings, or choose a photo instead.",
  openSettings: "Open phone settings",
  typeInstead: "Type it instead",
  offlineRead: "No connection, so we couldn't read it. Nothing was saved. Type it instead: it saves on your phone.",
  slowRead: "This is taking too long on this network. Nothing was saved. Try again, or type it instead.",
  micTrouble: "We couldn't start the microphone. Please try again, or type it instead.",
  cameraTrouble: "We couldn't open the camera. Please try again, or choose a photo instead.",
  consentNotSaved: "We couldn't keep your choice just now. Please try again when you have a connection.",
  pasteEmpty: "Nothing to paste yet. Copy the bank alert or message first, then tap Paste.",
  pasteAlert: "Paste a bank alert",
};

const PCM: CaptureCopy = {
  weHeard: (text) => `Wetin we hear: “${text}”`,
  speakIdle: "Tap the mic, talk wetin you spend, like “bus 300 yesterday”.",
  speakStart: "Talk wetin you spend",
  speakStop: "Stop to dey listen",
  cancel: "Cancel",
  recordingNotKept: "We go read wetin you talk, then delete am. We no dey keep am.",
  photoNotKept: "E go take small time. Once we read am, we go delete the photo.",
  choosePhoto: "Pick photo",
  micAsk: "PennyPlan need the microphone to hear you. Tap the mic make you allow am, or type am instead.",
  cameraAsk: "PennyPlan need the camera to snap the photo. Tap Take a photo make you allow am, or pick photo instead.",
  micOff: "Microphone dey off for PennyPlan. On am for your phone settings, or type am instead.",
  cameraOff: "Camera dey off for PennyPlan. On am for your phone settings, or pick photo instead.",
  openSettings: "Open phone settings",
  typeInstead: "Type am instead",
  offlineRead: "Network no dey, so we no fit read am. We no save anything. Type am instead: e go save for your phone.",
  slowRead: "E dey take too long for this network. We no save anything. Try again, or type am instead.",
  micTrouble: "The microphone no gree start. Abeg try again, or type am instead.",
  cameraTrouble: "The camera no gree open. Abeg try again, or pick photo instead.",
  consentNotSaved: "We no fit keep wetin you choose now. Abeg try again when network dey.",
  pasteEmpty: "Nothing dey to paste. Copy the bank alert or message first, then tap Paste.",
  pasteAlert: "Paste bank alert",
};

export const captureCopyEnglish: CaptureCopy = EN;
export const captureCopy = (lang: Lang): CaptureCopy => (lang === "PCM" ? PCM : EN);
