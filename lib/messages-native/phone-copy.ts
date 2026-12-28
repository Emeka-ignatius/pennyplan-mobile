import type { Lang } from "@/lib/messages/messages";

/**
 * Words for entries the server could not take (the Home card "needs a look", the entry's own mark and sheet, and Settings ›
 * On this phone) that the web's `lib/messages` doesn't have. Lines it has are used from there: "1 entry needs a look"
 * (`homeCopy.needLook`), "… waiting to send" (`homeCopy.waitingToSend`), "Everything is saved", "On this phone", "Send now", and
 * the reason itself (`friendlyError`, e.g. "Pick a category for spending, or switch this entry to money received.").
 * Mobile-only for now: each line is to move to the web's copy and come back through `pnpm shared:pull`. Same rules as
 * `lib/messages`: plain, kind, no jargon, no blame (phone-copy.test.ts). Pidgin lines are a first pass and need a native
 * speaker's review before launch.
 */
export interface PhoneCopy {
  /** under the Home card's title: calm, and says what to do */
  keptIntro: string;
  /** the button on a refused entry */
  fixIt: string;
  /** the same button, read by a screen reader */
  fixLabel: (amount: string) => string;
  /** the entry sheet's sync line for a refused entry */
  syncNeedsLook: string;
  /** the edit sheet's Spent / Received switch, read by a screen reader */
  kindLabel: string;
  /** On this phone: the two lists */
  refusedTitle: string;
  waitingTitle: string;
  /** a change to a debt in either list (debts are fixed on the debt itself) */
  debtChange: string;
  /** the On this phone button (the web's Settings line, kept here under another name: screens must never name the sync's direct send) */
  sendWaiting: string;
  /** an entry in a list: "₦30,000 spent" / "+₦30,000 received" */
  spentLine: (amount: string) => string;
  receivedLine: (amount: string) => string;
}

const EN: PhoneCopy = {
  keptIntro: "Kept on your phone, nothing is lost. Fix it and it sends again.",
  fixIt: "Fix it",
  fixLabel: (amount) => `Fix the ${amount} entry`,
  syncNeedsLook: "Not sent yet. It needs a look.",
  kindLabel: "Spent or received",
  refusedTitle: "Needs a look",
  waitingTitle: "Waiting to send",
  debtChange: "A change to a debt",
  sendWaiting: "Send now",
  spentLine: (amount) => `${amount} spent`,
  receivedLine: (amount) => `+${amount} received`,
};

const PCM: PhoneCopy = {
  keptIntro: "E dey your phone, nothing lost. Fix am and e go send again.",
  fixIt: "Fix am",
  fixLabel: (amount) => `Fix the ${amount} one`,
  syncNeedsLook: "E never send. Check am small.",
  kindLabel: "You spend or you collect",
  refusedTitle: "Check these ones",
  waitingTitle: "E dey wait to send",
  debtChange: "One change for debt",
  sendWaiting: "Send am now",
  spentLine: (amount) => `${amount} you spend`,
  receivedLine: (amount) => `+${amount} you collect`,
};

export const phoneCopyEnglish: PhoneCopy = EN;
export const phoneCopy = (lang: Lang): PhoneCopy => (lang === "PCM" ? PCM : EN);
