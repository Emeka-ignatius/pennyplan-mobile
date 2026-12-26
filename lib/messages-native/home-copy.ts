import type { Lang } from "@/lib/messages/messages";

/**
 * Home words the web's `lib/messages/copy.ts` doesn't have yet (Main, P2-Saved, P2-SavedOffline). Mobile-only for now:
 * each line is to move to the web's `lib/messages` and come back through `pnpm shared:pull`. Everything Home can say
 * with the web's words (greeting, "Today · ₦6,300", "See all", the safe-to-spend lines) comes from `homeCopy`.
 * Pidgin lines are a first pass and need a native speaker's review before launch.
 */
export interface HomeNativeCopy {
  /** under the safe-to-spend number for a few seconds after a save */
  wasBefore: (amount: string) => string;
  /** DESIGN.md "States": the amber offline banner */
  offlineBanner: string;
  waitingCount: (n: number) => string;
  /** after the streak line, while nothing is logged today */
  keepGoing: string;
  /** the hero when there is no signal and no number kept from before */
  safeOffline: string;
  /** a screen reader name for the hero card (it opens Budgets) */
  openBudgets: string;
  /** an entry's time when it was made under a minute ago */
  justNow: string;
  /** the toast after a save that reached the server */
  savedToast: (what: string, amount: string) => string;
  /** the toast after a save that is on the phone and not sent yet */
  savedOnPhoneToast: (what: string, amount: string) => string;
}

const EN: HomeNativeCopy = {
  wasBefore: (amount) => `Was ${amount} before this spend`,
  offlineBanner: "You're offline. Entries are saved on this phone.",
  waitingCount: (n) => `${n} waiting to sync`,
  keepGoing: "Keep it going today.",
  safeOffline: "Your safe-to-spend number shows here when you're back online.",
  openBudgets: "Open your budgets",
  justNow: "Just now",
  savedToast: (what, amount) => `${what} ${amount} saved`,
  savedOnPhoneToast: (what, amount) => `${what} ${amount} saved on your phone`,
};

const PCM: HomeNativeCopy = {
  wasBefore: (amount) => `E bin be ${amount} before this spend`,
  offlineBanner: "Network no dey. Your entries dey safe for this phone.",
  waitingCount: (n) => `${n} dey wait to send`,
  keepGoing: "No stop today.",
  safeOffline: "Wetin you fit spend go show here when network come back.",
  openBudgets: "Open your budget dem",
  justNow: "Just now",
  savedToast: (what, amount) => `${what} ${amount} don save`,
  savedOnPhoneToast: (what, amount) => `${what} ${amount} don save for your phone`,
};

export const homeNativeCopyEnglish: HomeNativeCopy = EN;
export const homeNativeCopy = (lang: Lang): HomeNativeCopy => (lang === "PCM" ? PCM : EN);
