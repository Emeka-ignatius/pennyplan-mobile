import type { Lang } from "@/lib/messages/messages";

/**
 * Words the app's base components need that `lib/messages` (a checksum-locked copy of the web) doesn't have yet.
 * Mobile-only for now: each line is to move to the web's `lib/messages` and come back here through `pnpm shared:pull`,
 * after which this file shrinks. Same rules as `lib/messages`: plain, kind, no jargon, no blame (ui-copy.test.ts).
 * Pidgin lines are a first pass and need a native speaker's review before launch.
 */
export interface UiCopy {
  /** sheet ✕ button */
  close: string;
  /** keypad keys, read by a screen reader */
  keypadLabel: string;
  keypadBackspace: string;
  keypadThousand: string;
  keypadThreeZeros: string;
  /** a row still on the phone */
  entryWaiting: string;
  /** a row the server could not take: it needs a look (lib/messages-native/phone-copy.ts has the rest) */
  entryNeedsLook: string;
  /** skeleton, read by a screen reader */
  loading: string;
  /** entry row, read by a screen reader */
  spokenSpent: (amount: string, title: string) => string;
  spokenReceived: (amount: string, title: string) => string;
}

const EN: UiCopy = {
  close: "Close",
  keypadLabel: "Amount keypad",
  keypadBackspace: "Delete last digit",
  keypadThousand: "Times a thousand",
  keypadThreeZeros: "Three zeros",
  entryWaiting: "Waiting to sync",
  entryNeedsLook: "Needs a look before it can send",
  loading: "Loading",
  spokenSpent: (amount, title) => `Spent ${amount}, ${title}`,
  spokenReceived: (amount, title) => `Received ${amount}, ${title}`,
};

const PCM: UiCopy = {
  close: "Close am",
  keypadLabel: "Number keys for amount",
  keypadBackspace: "Comot last number",
  keypadThousand: "Times one thousand",
  keypadThreeZeros: "Three zero",
  entryWaiting: "E dey wait to send",
  entryNeedsLook: "Check am before e fit send",
  loading: "E dey load",
  spokenSpent: (amount, title) => `You spend ${amount}, ${title}`,
  spokenReceived: (amount, title) => `You collect ${amount}, ${title}`,
};

export const uiCopyEnglish: UiCopy = EN;
export const uiCopy = (lang: Lang): UiCopy => (lang === "PCM" ? PCM : EN);
