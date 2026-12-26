import type { Lang } from "@/lib/messages/messages";

/**
 * Quick-add words the web's `lib/messages/copy.ts` doesn't have yet (P2-AddType, P2-AddPaste, P2-Confirm, P2-Income).
 * Everything the web already says ("Add a spend", "Spent", "Received", "Type", "Check it", "Reading…", "Is this right?",
 * "Save", "Saving…", "Undo", "Edit", "Category", "When", "Today", "Yesterday", the amount problems, the offline draft
 * line) comes from `homeCopy`. Mobile-only for now: each line is to move to the web's `lib/messages`.
 * Pidgin lines are a first pass and need a native speaker's review before launch.
 */
export interface AddCopy {
  /** sheet title on the Received side */
  titleIncome: string;
  /** screen reader names of the two button groups at the top */
  typeGroup: string;
  howGroup: string;
  /** the fourth way to add (DESIGN.md "Type · Speak · Paste alert") */
  tabPaste: string;
  /** chips under the box: what was read from the words */
  whatWeRead: string;
  recentCategories: string;
  /** the channel chip when no place is chosen */
  noChannel: string;
  /** Confirm Card rows */
  paidWith: string;
  receivedIn: string;
  noteRow: string;
  noNote: string;
  /** the channel was not in the words, so the last one was used */
  usedLast: string;
  /** "We read: “rice 4500”" above the Confirm Card (typed or pasted words) */
  weRead: (text: string) => string;
  /** Paste alert */
  pastedLabel: string;
  pasteHowTo: string;
  /** SPEC 13.1 item 16 (recommended answer): what is kept from a bank message */
  pasteKeeps: string;
  /** the Confirm Card's Edit and close, read by a screen reader */
  changeRow: (row: string) => string;
  /** the amount on the Confirm Card when the reading found none */
  addAmount: string;
  /** the phone could not keep the entry (storage trouble); everything typed stays */
  saveProblem: string;
}

const EN: AddCopy = {
  titleIncome: "Add money received",
  typeGroup: "Spent or received",
  howGroup: "How to add",
  tabPaste: "Paste alert",
  whatWeRead: "What we read",
  recentCategories: "Recent categories",
  noChannel: "Where from?",
  paidWith: "Paid with",
  receivedIn: "Received in",
  noteRow: "Note",
  noNote: "No note",
  usedLast: "You didn't say. We used your last one.",
  weRead: (text) => `We read: “${text}”`,
  pastedLabel: "Pasted message",
  pasteHowTo: "Press and hold in the box, then tap Paste.",
  pasteKeeps: "We keep the amount, bank and charge only. Never your balance or account number.",
  changeRow: (row) => `Change ${row.toLowerCase()}`,
  addAmount: "Add the amount",
  saveProblem: "That didn't save on your phone. Your words are still here. Please try again.",
};

const PCM: AddCopy = {
  titleIncome: "Add money wey you collect",
  typeGroup: "You spend or you collect",
  howGroup: "How you wan add am",
  tabPaste: "Paste alert",
  whatWeRead: "Wetin we read",
  recentCategories: "Category wey you use recently",
  noChannel: "From where?",
  paidWith: "You pay with",
  receivedIn: "E enter for",
  noteRow: "Note",
  noNote: "No note",
  usedLast: "You no talk am. We use the last one wey you use.",
  weRead: (text) => `Wetin we read: “${text}”`,
  pastedLabel: "Message wey you paste",
  pasteHowTo: "Press the box hold am, then tap Paste.",
  pasteKeeps: "Na only the amount, bank and charge we dey keep. We no dey keep your balance or account number.",
  changeRow: (row) => `Change ${row.toLowerCase()}`,
  addAmount: "Put the amount",
  saveProblem: "E no save for your phone. Wetin you type still dey here. Abeg try again.",
};

export const addCopyEnglish: AddCopy = EN;
export const addCopy = (lang: Lang): AddCopy => (lang === "PCM" ? PCM : EN);
