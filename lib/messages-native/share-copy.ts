import type { Lang } from "@/lib/messages/messages";

/**
 * Words for sharing text into PennyPlan from another app (M8, P5-ShareTarget): a bank alert or any message, shared
 * from Messages or WhatsApp, opens quick add on Paste alert with the words in. These are the calm lines around that.
 * The shared words themselves never appear in a toast or a log. Pidgin lines are a first pass and need a native
 * speaker's review before launch. Mobile-only for now.
 */
export interface ShareCopy {
  /** shared while signed out or still in setup: the words wait on this phone */
  kept: string;
  /** something was shared that PennyPlan can't use (no words in it) */
  nothingToKeep: string;
}

const EN: ShareCopy = {
  kept: "We kept your message on this phone. It opens in quick add once you are in.",
  nothingToKeep: "PennyPlan can take words only. Copy the message, then paste it in quick add.",
};

const PCM: ShareCopy = {
  kept: "We keep your message for this phone. E go open for quick add once you enter.",
  nothingToKeep: "PennyPlan fit take words only. Copy the message, then paste am for quick add.",
};

export const shareCopy = (lang: Lang): ShareCopy => (lang === "PCM" ? PCM : EN);
export const shareCopyEnglish = EN;
