import type { Lang } from "@/lib/messages/messages";

/**
 * Settings words the app needs that the web's `lib/messages/settings-copy.ts` (a checksum-locked copy) doesn't have.
 * Everything else on the Settings screens comes from that file. Mobile-only for now: each line is to move to the web's
 * copy and come back through `pnpm shared:pull`. Same rules as `lib/messages`: plain, kind, no jargon, no blame
 * (settings-copy.test.ts). Pidgin lines are a first pass and need a native speaker's review before launch.
 */
export interface SettingsNativeCopy {
  /** the header's back arrow, read by a screen reader */
  back: string;
  signingOut: string;
  helpRow: string;
  helpHint: string;
  aboutVersion: (version: string) => string;
  /** the Reminders screen: the heading over every kind but the daily one */
  moreReminders: string;
  /** the time sheet: what the chips are */
  pickTime: string;
  channelsTapHint: string;
  /** Privacy: the in-app links Play asks for */
  readTerms: string;
  readPrivacy: string;
  /** Privacy: the file picker step, said before it opens */
  downloadWhere: string;
  /** the delete dialog's three plain lines (P5-DeleteAccount) */
  deleteGoes: string;
  deleteMoneySafe: string;
  deleteCopyFirst: string;
  /** the hub's Categories row when the person has some of their own (P5-Settings "2 of your own") */
  categoriesOwn: (count: number) => string;
  categoriesTapHint: string;
  /** DESIGN.md "Dialog": disconnecting WhatsApp asks first */
  whatsappUnlinkTitle: string;
  whatsappUnlinkBody: string;
}

const EN: SettingsNativeCopy = {
  back: "Back",
  signingOut: "Signing out…",
  helpRow: "Help",
  helpHint: "Questions and how to reach us",
  aboutVersion: (version) => `Version ${version}`,
  moreReminders: "More reminders",
  pickTime: "Pick a time",
  channelsTapHint: "Tap a place to change its name or kind.",
  readTerms: "Read the terms",
  readPrivacy: "Read the privacy notice",
  downloadWhere: "Choose a folder on your phone to keep the file in.",
  deleteGoes: "Your entries, budgets and debts go. This cannot be undone.",
  deleteMoneySafe: "Your bank and wallet money is not touched. PennyPlan never holds it.",
  deleteCopyFirst: "Want a copy first? Download my entries",
  categoriesOwn: (count) => `${count} of your own`,
  categoriesTapHint: "Tap one of yours to change its name or remove it.",
  whatsappUnlinkTitle: "Unlink this number?",
  whatsappUnlinkBody: "Messages from it will stop being logged. You can link it again any time.",
};

const PCM: SettingsNativeCopy = {
  back: "Go back",
  signingOut: "I dey comot you…",
  helpRow: "Help",
  helpHint: "Questions and how to reach us",
  aboutVersion: (version) => `Version ${version}`,
  moreReminders: "Other reminders",
  pickTime: "Choose time",
  channelsTapHint: "Tap one place to change im name or kind.",
  readTerms: "Read the terms",
  readPrivacy: "Read the privacy notice",
  downloadWhere: "Choose one folder for your phone wey the file go stay.",
  deleteGoes: "All your entries, budgets and debts go comot. You no fit bring dem back.",
  deleteMoneySafe: "Nobody go touch your bank or wallet money. PennyPlan no dey hold am.",
  deleteCopyFirst: "You want copy first? Download my entries",
  categoriesOwn: (count) => `${count} wey be your own`,
  categoriesTapHint: "Tap one of your own to change im name or remove am.",
  whatsappUnlinkTitle: "Unlink this number?",
  whatsappUnlinkBody: "We no go log message from am again. You fit link am back any time.",
};

export const settingsNativeCopyEnglish: SettingsNativeCopy = EN;
export const settingsNativeCopy = (lang: Lang): SettingsNativeCopy => (lang === "PCM" ? PCM : EN);
