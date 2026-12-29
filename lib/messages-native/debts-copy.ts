import type { Lang } from "@/lib/lang";
import { debtsArea, underWebLines, webDebtWords } from "@/lib/lang/words";
import type { DebtsCopy } from "@/lib/messages/debts-copy";

/**
 * Words for My Debts on the phone (P4-Debts, -DebtNew, -DebtDetail, -DebtPay, -DebtCleared).
 *
 * 1. `debtWords(lang)`: the web's own debt lines (`lib/messages/debts-copy.ts`), in the person's language by the web's language
 *    system (lib/lang/words.ts: reviewed lines only, English otherwise). The web has no Pidgin for debts yet, so for Pidgin the
 *    lines these screens show are given a first pass here, laid under the web's (a reviewed web line always wins); any line not
 *    given stays English. Yoruba, Igbo and Hausa get only the web's reviewed lines.
 * 2. `debtsNativeCopy(lang)`: lines the artboards need that the web copy doesn't have.
 *
 * Mobile-only for now: each line is to move to the web's `lib/messages` and come back through `pnpm shared:pull`.
 * Same rules as `lib/messages`: talk about clearing and progress, never about being "in debt"; no jargon, no blame
 * (debts-copy.test.ts). Pidgin lines are a first pass and need a native speaker's review before launch. "My Debts" in Pidgin is
 * the owner's agreed "Wetin I dey owe" (SPEC_DEBTS section 10).
 */
const PCM_DEBTS: Partial<Omit<DebtsCopy, "problems">> & { problems: DebtsCopy["problems"] } = {
  title: "Wetin I dey owe",
  sectionTitle: "Clear my debts",
  recordOnly: "PennyPlan only dey keep di record. Di money na between you and dem.",
  emptyHint: "You dey owe person? Track am here.",
  emptyTitle: "Nothing dey here yet",
  emptyBody: "Add person wey you dey owe, then record every payment as you pay. PennyPlan go show how much remain.",
  add: "Add debt",
  announcePrivate: "Na only you fit see am. We no dey pay or contact anybody for you.",
  owed: "Wetin you owe",
  paid: "Wetin you don pay",
  left: "Wetin remain",
  peopleCount: (n) => `${n} ${n === 1 ? "person" : "people"}`,
  openTitle: "Still to clear",
  clearedTitle: "Don clear",
  forgivenTitle: "Dem forgive am",
  rowLeft: (left, total) => `${left} remain out of ${total}`,
  ofTotal: (total) => `remain out of ${total}`,
  rowAria: (name, left, total) => `${name}: ${left} remain out of ${total}. Open di history`,
  progressLabel: (percent) => `${percent}% don pay`,
  pay: "Pay",
  payAria: (name) => `Pay ${name}`,
  payAll: (amount) => `Pay all ${amount}`,
  dueToday: "E due today",
  dueTomorrow: "E due tomorrow",
  dueIn: (days) => `E go due in ${days} ${days === 1 ? "day" : "days"}`,
  dueOn: (date) => `E due ${date}`,
  duePast: (date) => `E suppose clear ${date}`,
  overpaidNote: (amount) => `${amount} pass wetin you owe`,
  clearedOn: (date) => `Clear ${date}`,
  addTitle: "Add debt",
  who: "Who you dey owe?",
  whoPlaceholder: "Name, like Tunde",
  howMuch: "How much?",
  dueDate: "When you wan clear am? (you fit skip)",
  clearDate: "No date",
  noteLabel: "Note (you fit skip)",
  borrowNotIncome: "Dis one no go change wetin you spend.",
  saveDebt: "Save debt",
  debtSaved: "Debt don save for your phone",
  exists: (name) => `You don already dey owe ${name}. Add am join?`,
  existsAdd: "Add am join",
  existsSeparate: "Keep am separate",
  payTitle: (name) => `Pay ${name}`,
  payHint: (left) => `${left} remain`,
  savePayment: "Record payment",
  paymentSaved: (name, left) => `You don pay ${name}. ${left} remain.`,
  paymentSavedCleared: (name) => `You don pay ${name}. E don clear finish.`,
  overpay: (left) => `Na only ${left} remain. Record ${left}?`,
  overpayRecordLeft: (left) => `Record ${left}`,
  overpayRecordAll: (amount) => `Record ${amount} like that`,
  historyTitle: "History",
  noPayments: "You never pay anything yet.",
  historyStart: (amount) => `E start from ${amount}`,
  openPayment: "Open di payment",
  edit: "Change am",
  editTitle: "Change debt",
  borrowedMore: "I borrow more",
  moreTitle: (name) => `More from ${name}`,
  moreSaved: (amount) => `${amount} don add`,
  undoMore: "Take am back",
  forgive: "Mark am as forgiven",
  forgiveTitle: "Close dis debt?",
  forgiveBody: (left) => `${left} go show as forgiven, no be paid.`,
  forgiveYes: "Close am",
  forgiven: "E don close as forgiven.",
  reopen: "Open am again",
  reopened: "Debt don open again.",
  deleteDebt: "Delete debt",
  deleteTitle: "Make we keep di payments for your spending?",
  deleteBody: "Your payments go stay for Activity as normal spending. Na only di link to dis debt go comot.",
  deleteKeep: "Keep dem",
  deleteRemove: "Delete dem too",
  deleted: "Debt don delete.",
  back: "Go back",
  allCleared: "Every debt don clear. Well done.",
  problems: {
    name: "Write who you dey owe, 2 to 40 letters.",
    tooMany: "You fit keep up to 200 debts. Clear or delete one to add another one.",
    tooBig: "Dis one too big for PennyPlan to keep for one debt.",
    gone: "Dat debt no dey your phone again.",
    date: "Pick correct day, like 1st of December.",
  },
};

let pcmWords: DebtsCopy | null = null;

export const debtWords = (lang: Lang): DebtsCopy => (lang === "PCM" ? (pcmWords ??= underWebLines(debtsArea, "PCM", PCM_DEBTS as Partial<DebtsCopy>)) : webDebtWords(lang));

export interface DebtsNativeCopy {
  /** the overline on the navy card and the label on a debt's card */
  leftToPay: string;
  peopleLabel: string;
  /** "2 still to clear" */
  stillToClear: (n: number) => string;
  /** a cleared row: "Cleared 20 Dec · ₦25,000 paid" */
  clearedLine: (date: string, paid: string) => string;
  /** a forgiven row: "Forgiven · ₦5,000 paid" */
  forgivenLine: (paid: string) => string;
  /** a cleared row with no day to show: "₦25,000 paid" */
  paidOnly: (paid: string) => string;
  /** under what is left on a row: "of ₦50,000" */
  ofTotalShort: (total: string) => string;
  /** "40% paid · ₦20,000" */
  paidLine: (percent: number, paid: string) => string;
  /** "Note: for shop rent" */
  noteLine: (note: string) => string;
  notePlaceholder: string;
  detailFooter: string;
  recordPayment: string;
  moreOptions: string;
  moreSheetTitle: string;
  historyPaid: string;
  historyBorrowed: string;
  /** "20 Dec · OPay" */
  historySub: (date: string, channel: string | null) => string;
  paidFrom: string;
  leftAfter: string;
  allClearedShort: string;
  /** due date presets */
  dueWeek: string;
  dueTwoWeeks: string;
  dueMonth: string;
  dueThreeMonths: string;
  /** the chip that opens Android's date dialog for any day from today */
  pickDate: string;
  /** "15 Jan" */
  shortDate: (day: number, month: string) => string;
  months: readonly string[];
  /** the cleared moment */
  clearedTitle: (name: string) => string;
  paidBack: (amount: string) => string;
  clearedHabit: string;
  nextUp: (left: string, name: string) => string;
  backToDebts: string;
  seeHistory: string;
  /** the diary could not be read, or a change could not be saved */
  readProblemTitle: string;
  readProblemBody: string;
  saveProblem: string;
  undoProblem: string;
  /** read out for the pending mark */
  waiting: string;
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const EN: DebtsNativeCopy = {
  leftToPay: "Left to pay",
  peopleLabel: "People",
  stillToClear: (n) => `${n} still to clear`,
  clearedLine: (date, paid) => `Cleared ${date} · ${paid} paid`,
  forgivenLine: (paid) => `Forgiven · ${paid} paid`,
  paidOnly: (paid) => `${paid} paid`,
  ofTotalShort: (total) => `of ${total}`,
  paidLine: (percent, paid) => `${percent}% paid · ${paid}`,
  noteLine: (note) => `Note: ${note}`,
  notePlaceholder: "Like: for shop rent",
  detailFooter: "Payments also show in Activity as spending. Only you can see it. We never pay or contact anyone for you.",
  recordPayment: "Record a payment",
  moreOptions: "More options for this debt",
  moreSheetTitle: "More options",
  historyPaid: "Paid",
  historyBorrowed: "Borrowed",
  historySub: (date, channel) => (channel ? `${date} · ${channel}` : date),
  paidFrom: "Paid from",
  leftAfter: "Left after this",
  allClearedShort: "All cleared",
  dueWeek: "In 1 week",
  dueTwoWeeks: "In 2 weeks",
  dueMonth: "In 1 month",
  dueThreeMonths: "In 3 months",
  pickDate: "Pick a date",
  shortDate: (day, month) => `${day} ${month}`,
  months: MONTHS_EN,
  clearedTitle: (name) => `${name}: cleared.`,
  paidBack: (amount) => `${amount} paid back.`,
  clearedHabit: "You recorded every payment, one at a time, until it was done. That steady habit did this.",
  nextUp: (left, name) => `${left} left with ${name}. One step at a time.`,
  backToDebts: "Back to my debts",
  seeHistory: "See the history",
  readProblemTitle: "We couldn't open your debts just now",
  readProblemBody: "They are safe on this phone. Please try again.",
  saveProblem: "We couldn't save that on your phone. Please try again.",
  undoProblem: "We couldn't undo that just now. Please try again.",
  waiting: "Saved on your phone, waiting to send",
};

const PCM: DebtsNativeCopy = {
  leftToPay: "Wetin remain to pay",
  peopleLabel: "People",
  stillToClear: (n) => `${n} still remain to clear`,
  clearedLine: (date, paid) => `Clear ${date} · ${paid} don pay`,
  forgivenLine: (paid) => `Dem forgive am · ${paid} don pay`,
  paidOnly: (paid) => `${paid} don pay`,
  ofTotalShort: (total) => `out of ${total}`,
  paidLine: (percent, paid) => `${percent}% don pay · ${paid}`,
  noteLine: (note) => `Note: ${note}`,
  notePlaceholder: "Like: for shop rent",
  detailFooter: "Di payments go still show for Activity as spending. Na only you fit see am. We no dey pay or contact anybody for you.",
  recordPayment: "Record payment",
  moreOptions: "More things you fit do for dis debt",
  moreSheetTitle: "More options",
  historyPaid: "I pay",
  historyBorrowed: "I borrow",
  historySub: (date, channel) => (channel ? `${date} · ${channel}` : date),
  paidFrom: "I pay from",
  leftAfter: "Wetin go remain after dis one",
  allClearedShort: "E don clear finish",
  dueWeek: "In 1 week",
  dueTwoWeeks: "In 2 weeks",
  dueMonth: "In 1 month",
  dueThreeMonths: "In 3 months",
  pickDate: "Choose date",
  shortDate: (day, month) => `${day} ${month}`,
  months: MONTHS_EN,
  clearedTitle: (name) => `${name}: e don clear.`,
  paidBack: (amount) => `${amount} don pay back.`,
  clearedHabit: "You record every payment, one by one, until e finish. Na dat steady habit do am.",
  nextUp: (left, name) => `${left} remain for ${name}. Small small, e go finish.`,
  backToDebts: "Go back to my debts",
  seeHistory: "See di history",
  readProblemTitle: "We no fit open your debts now",
  readProblemBody: "Dem dey safe for dis phone. Abeg try again.",
  saveProblem: "We no fit save am for your phone. Abeg try again.",
  undoProblem: "We no fit undo am now. Abeg try again.",
  waiting: "E dey your phone, e dey wait to send",
};

export const debtsNativeCopyEnglish: DebtsNativeCopy = EN;
export const debtsNativeCopy = (lang: Lang): DebtsNativeCopy => (lang === "PCM" ? PCM : EN);
