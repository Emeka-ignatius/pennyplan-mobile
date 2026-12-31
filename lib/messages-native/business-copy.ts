import type { Lang } from "@/lib/lang";
import { businessArea, statementArea, underWebLines, webBusinessWords, webStatementWords } from "@/lib/lang/words";
import type { businessCopy } from "@/lib/messages/business-copy";
import type { statementCopy } from "@/lib/messages/statement-copy";

/**
 * Words for Business mode on the phone (B1-*, B2-* artboards).
 *
 * 1. `businessWords(lang)`: the web's own business lines (`lib/messages/business-copy.ts`), in the person's language by the web's
 *    language system (lib/lang/words.ts: reviewed lines only, English otherwise). The web has no Pidgin for business yet, so for
 *    Pidgin the lines these screens show get a first pass here, laid under the web's (a reviewed web line always wins); any line
 *    not given stays English. Yoruba, Igbo and Hausa get only the web's reviewed lines.
 * 2. `statementWords(lang)`: the same for the web's statement lines (`lib/messages/statement-copy.ts`), used by the report.
 * 3. `businessNativeCopy(lang)`: lines the artboards need that the web copy doesn't have.
 *
 * Mobile-only for now: each line is to move to the web's `lib/messages` and come back through `pnpm shared:pull`. Same rules as
 * `lib/messages`: PennyPlan only keeps the record, the cash figure is never a balance, losses are "under by", never red words;
 * no jargon, no blame (business-copy.test.ts). EVERY Pidgin line here is a first pass and needs a native speaker's review.
 */
type BusinessCopy = typeof businessCopy;
type StatementCopy = typeof statementCopy;

// PCM first pass (all of it)
const PCM_BUSINESS: Partial<BusinessCopy> = {
  rowTitle: "I dey run business",
  rowHintOff: "Keep your business money separate from your own.",
  rowHintPaused: "E don off. Your business entries still dey.",
  title: "My business",
  intro: "Keep wetin your business dey make and spend separate from your own money. PennyPlan only dey keep the record.",
  nameLabel: "Business name",
  startedLabel: "You start am on",
  startedHint: "The day wey you start to log am.",
  cashLabel: "Cash wey the business get now",
  cashPlaceholder: "No be must",
  cashHint: "For cash wey the business don already get. Money wey you put inside better make you log am as entry. The cash figure na from wetin you log. E no be bank balance.",
  turnOn: "Turn on Business mode",
  turningOn: "E dey turn on…",
  save: "Save the changes",
  saving: "E dey save…",
  turnOff: "Turn off Business mode",
  turningOff: "E dey turn off…",
  turnOnAgain: "Turn am on again",
  turningOnAgain: "E dey turn on…",
  turnedOn: "Business mode don on.",
  saved: "E don save",
  turnedOffNote: "Business screens don hide. Your business entries still dey, dem go come back when you turn am on.",
  turnedOnAgain: "Business screens don come back, with all your entries.",
  personalUnchanged: "Your own money, budgets and Insights no dey ever include business entries.",
  nameShort: "Give your business name wey get at least 2 letters.",
  nameLong: "Abeg make the name no pass 40 letters.",
  dayMissing: "Pick the day wey you start.",
  dayFuture: "Pick day wey don already reach.",
  cashUnreadable: 'We no fit read that amount. Try "50000" or "50k".',
  cashZero: "Leave am empty, or put more than ₦0.",
  cashTooBig: "That amount too big for us to keep. Abeg check am.",
  addTitle: "Add to your business",
  tabSale: "Sale",
  tabCost: "Cost",
  tabCapital: "Capital",
  tabTakenOut: "Wetin you comot",
  tabsLabel: "Which kind entry",
  hintSale: "Money wey your customers pay you.",
  hintCost: "Money wey the business spend.",
  hintCapital: "Capital na your own money wey you put inside the business. E no be profit.",
  hintTakenOut: "Money wey you comot from the business for yourself. E go also show for your own money, as money wey you receive.",
  typeLabel: "Type am the way you dey talk am",
  typeButton: "Fill am in",
  filledAll: "We don fill am from your words. Check am, then log am.",
  filledSome: "We don fill wetin we fit read. Check the rest, then log am.",
  filledNothing: "We no fit read amount from that one. Type am for the box below.",
  costForLabel: "Wetin you use am do?",
  costForProblem: "Pick wetin this cost na for.",
  categoryStock: "Stock",
  categoryPackaging: "Packaging",
  categoryTransport: "Transport",
  categoryRent: "Rent",
  categoryStaff: "Workers",
  categoryUtilities: "Gas & fuel", // was "Light, water & gas": light and water have their own categories since 30 Dec 2026
  categoryEquipment: "Equipment",
  categoryMarketing: "Advert",
  categoryFees: "Charges",
  categoryOther: "Other costs",
  // 30 Dec 2026 (eight more cost categories): first pass, native speaker to review.
  categoryDelivery: "Delivery & dispatch",
  categoryElectricity: "Light",
  categoryDataAirtime: "Data & airtime",
  categoryRepairs: "Repair",
  categorySupplies: "Supplies",
  categoryWater: "Water",
  categoryLevies: "Levy & tax",
  categorySpoilage: "Goods wey spoil",
  savedTakenOut: "E don save for your phone. E go also show as money wey you receive.",
  couldNotSave: "We no fit save that one. Abeg check the amount and try again.",
  logIt: "Log am",
  logItAnother: "Log am and add another one",
  startAgain: "Start again",
  modeLabel: "Personal or business",
  modePersonal: "Personal",
  modeBusiness: "Business",
  thisMonth: "This month",
  cardSales: "Sales",
  cardCosts: "Costs",
  capitalIn: "Capital wey enter",
  earnedBack: "Wetin don come back",
  cashShould: "Cash wey the business suppose get",
  cashNote: "Na from wetin you log we take calculate am. E no be bank balance.",
  emptyHome: "Log your first sale or cost make you see how the business dey do.",
  lossMonth: "Costs pass sales this month. See where the money go.",
  costsTitle: "Where the money go",
  costsNone: "No cost dey this month.",
  useLabel: "Wetin I dey use PennyPlan for",
  useOffTitle: "Make we off Business mode too?",
  useOffBody: "Your business entries go still dey anyhow.",
  useOffYes: "Off am",
  useOffKeep: "Leave am on",
  useResumeTitle: "Make we on Business mode again?",
  useResumeYes: "On am",
  useCancel: "No be now",
  activityTitle: "Business activity",
  activitySubtitle: "Everything wey your business don log, the new ones first.",
  activitySearch: "Search notes, costs or amounts",
  kindSale: "Sale",
  kindCapital: "Capital wey you put",
  kindTakenOut: "Wetin you comot",
  waitingToSend: "e dey wait to send",
  addToBusiness: "Add to your business",
  pausedTitle: "Business mode don off",
  pausedAction: "On am for Settings",
  loadingLabel: "We dey load your business",
  reportOpen: "Full report",
  reportTitle: "Business report",
  reportIntro: "Pick the days wey you wan look.",
  reportBack: "Go back to your business",
  reportNone: "Nothing dey logged for the business for those days.",
  reportShort: "This phone no get all the old entries, so these figures fit short. The PDF wey we go email get all of dem.",
  futureStart: "The first day no fit be for future.",
  rowSales: "Sales",
  rowCostOfGoods: "Cost of goods",
  rowCostOfGoodsHint: "Stock, packaging and goods wey spoil",
  rowGross: "Gross profit",
  rowGrossHint: "Sales minus cost of goods",
  rowRunning: "Running costs",
  rowRunningHint: "All the other costs",
  rowNet: "Net profit",
  rowMargin: "Margin",
  rowCapital: "Capital wey enter",
  rowTakenOut: "Wetin you comot",
  bestDay: "Best day",
  lowestDay: "Day wey e low pass",
  rightNow: "As e be now",
  emailPdf: "Email me the PDF",
  emailing: "E dey send…",
  emailNote: "The PDF go go the email wey dey your account. Na record of wetin you log, e no be accounting or tax advice.",
  emailQuiet: "Entries from this phone wey never send no go dey the PDF yet.",
  announceBadge: "New",
  announceTitle: "Business mode",
  announceIntro: "Keep your sales and costs separate from your own money, and see your profit every day.",
  announceStep1: "Log sale or cost.",
  announceStep1Body: 'For the app, or start with b for WhatsApp: "b sold 12500".',
  announceStep2: "See your profit.",
  announceStep2Body: "Today, this week and this month, we go calculate am for you.",
  announceStep3: "Know when e don pay you back.",
  announceStep3Body: "Add wetin you put inside and watch am come back.",
  announcePrivate: "Na only you fit see am. PennyPlan no dey ever hold or move your money.",
  announceCta: "Set up my business",
  announceLater: "Maybe later",
  announceClose: "Close",
};

// PCM first pass (all of it)
const PCM_STATEMENT: Partial<StatementCopy> = {
  periodLabel: "Which period?",
  thisWeek: "This week",
  lastWeek: "Last week",
  thisMonth: "This month",
  lastMonth: "Last month",
  custom: "My own dates",
  from: "From",
  to: "To",
  pickDates: "Pick the first and the last day.",
  datesOrder: "The last day suppose come after the first one, and statement no fit pass one year.",
  sent: (email: string) => `E don go ${email}. Check your inbox.`,
  empty: "Nothing dey logged for that period, so nothing dey to send.",
  needsSignal: "Connect to internet make you fit get statement.",
  tooSoon: "We just send statement now now. Wait small.",
  limit: "Na all the statements for today be that. You fit ask again tomorrow.",
  noEmail: "Add email address to your account make you fit get statements by email.",
  notReady: "We no fit send the email just now. Try again small time.",
  tooBig: "Entries too plenty for one statement. Pick shorter period.",
};

let businessPcm: BusinessCopy | null = null;
let statementPcm: StatementCopy | null = null;

export const businessWords = (lang: Lang): BusinessCopy => (lang === "PCM" ? (businessPcm ??= underWebLines(businessArea, "PCM", PCM_BUSINESS)) : webBusinessWords(lang));
export const statementWords = (lang: Lang): StatementCopy => (lang === "PCM" ? (statementPcm ??= underWebLines(statementArea, "PCM", PCM_STATEMENT)) : webStatementWords(lang));
/** The keys given a Pidgin line (for the review list and the test that every one exists in English). */
export const pidginBusinessKeys = Object.keys(PCM_BUSINESS) as (keyof BusinessCopy)[];

export interface BusinessNativeCopy {
  // Business home (B1-BusinessHome, B2-BusinessOnlyHome)
  rangeLabel: string;
  rangeToday: string;
  rangeWeek: string;
  rangeMonth: string;
  heroToday: string;
  heroWeek: string;
  heroMonth: (month: string) => string;
  /** a day or period when costs were higher than sales: amber words, never red (SPEC 13.1 item 4) */
  underBy: (amount: string) => string;
  soldFrom: (amount: string) => string;
  paidBack: (percent: number) => string;
  paidBackLabel: string;
  weekTitle: string;
  weekUnder: string;
  weekBarsLabel: (profit: number, under: number) => string;
  putInTitle: string;
  putInOf: (earned: string, total: string) => string;
  earnedBackPercent: (percent: number) => string;
  todayTitle: string;
  todaySold: (amount: string) => string;
  seeAllCount: (n: number) => string;
  todayEmpty: string;
  sold: string;
  costs: string;
  keepOf100: (amount: string) => string;
  /** the business Penny Bar */
  barLabel: string;
  barExample: string;
  // the add / change sheet
  editTitle: string;
  howPaid: string;
  when: string;
  costOfGoodsNote: string;
  runningCostNote: string;
  delete: string;
  entryGone: string;
  deleted: (what: string, amount: string) => string;
  deleteProblem: string;
  // activity
  dayTotals: (sales: string, costs: string) => string;
  periodLabel: string;
  // report and statement sent (B2-Report, B2-StatementSent)
  sentTitle: string;
  sentBody: (business: string, email: string) => string;
  sentBusiness: string;
  sentDays: string;
  sentProfit: string;
  sentAt: string;
  sentToday: (time: string) => string;
  sentLater: string;
  openEmail: string;
  backToReport: string;
  // settings and setup
  dayLabelHint: string;
  dayUnreadable: string;
  dayReadAs: (day: string) => string;
  rowOn: (name: string) => string;
  // "use that account instead" (B2-OtherAccount)
  otherLead: string;
  otherLink: string;
  otherTail: string;
  otherTitle: string;
  otherBody: string;
  otherAfter: string;
  otherCantSee: string;
  otherGo: string;
  otherGoing: string;
  otherStay: string;
  otherNotEmpty: string;
  // a business-only person whose business is turned off: they stay on the business side and can turn it back on here
  pausedOnlyTitle: string;
  pausedOnlyBody: string;
  pausedOnlyTurnOn: string;
  pausedOnlyTurningOn: string;
  pausedOnlySettings: string;
  /** turning it back on needs the server; with no signal this calm line shows under the button */
  pausedOnlyNeedsSignal: string;
}

const EN: BusinessNativeCopy = {
  rangeLabel: "Show profit for",
  rangeToday: "Today",
  rangeWeek: "This week",
  rangeMonth: "Month",
  heroToday: "Profit today",
  heroWeek: "Profit this week",
  heroMonth: (month) => `Profit in ${month}`,
  underBy: (amount) => `Under by ${amount}`,
  soldFrom: (amount) => `from ${amount} sold`,
  paidBack: (percent) => `${percent}% paid back`,
  paidBackLabel: "paid back",
  weekTitle: "Profit this week",
  weekUnder: "under",
  weekBarsLabel: (profit, under) => `${profit} ${profit === 1 ? "day" : "days"} with a profit, ${under} under`,
  putInTitle: "Money you put in",
  putInOf: (earned, total) => `${earned} of ${total}`,
  earnedBackPercent: (percent) => `${percent}% earned back`,
  todayTitle: "Today",
  todaySold: (amount) => `Today · sold ${amount}`,
  seeAllCount: (n) => `See all ${n}`,
  todayEmpty: "Nothing logged for the business today.",
  sold: "Sold",
  costs: "Costs",
  keepOf100: (amount) => `You keep ${amount} of every ₦100 you sell`,
  barLabel: "Add a sale or cost",
  barExample: "sold 5 packs 12500",
  editTitle: "Change this entry",
  howPaid: "How they paid",
  when: "When",
  costOfGoodsNote: "Cost of goods: stock, packaging and spoilt stock come off your sales first, so you see your gross profit.",
  runningCostNote: "Running cost: it comes off your profit, but not off the cost of what you sold.",
  delete: "Delete",
  entryGone: "This entry is no longer here. It may have been deleted on another phone.",
  deleted: (what, amount) => `${what} ${amount} deleted`,
  deleteProblem: "We couldn't delete that just now. Please try again.",
  dayTotals: (sales, costs) => `Sales ${sales} · Costs ${costs}`,
  periodLabel: "Which days",
  sentTitle: "Your statement is on its way",
  sentBody: (business, email) => `We emailed the PDF for ${business} to ${email}. Check your inbox.`,
  sentBusiness: "Business",
  sentDays: "Days",
  sentProfit: "Profit in it",
  sentAt: "Sent",
  sentToday: (time) => `Today, ${time}`,
  sentLater: "It can take a few minutes. Not there yet? Look in Spam or Promotions.",
  openEmail: "Open email app",
  backToReport: "Back to the report",
  dayLabelHint: "Like 6/11/2026 (day, month, year).",
  dayUnreadable: "Write the day like 6/11/2026 (day, month, year).",
  dayReadAs: (day) => `That's ${day}.`,
  rowOn: (name) => name,
  otherLead: "Already use PennyPlan for your own spending? ",
  otherLink: "Use that account instead",
  otherTail: ", so everything stays together.",
  otherTitle: "Use your other account?",
  otherBody: "We'll sign you out of this new account so you can sign in with the one you already use. Nothing is deleted.",
  otherAfter: "After you sign in, we'll open Settings › I run a business so you can add it there.",
  otherCantSee: "We can't see your other account, so only you can tell us.",
  otherGo: "Sign in with my other account",
  otherGoing: "Signing out…",
  otherStay: "Stay here",
  otherNotEmpty: "This phone still has entries waiting to send. Carry on here, or sign out from Settings later.",
  pausedOnlyTitle: "Your business is turned off",
  pausedOnlyBody: "All your business entries are kept. Turn it on again to see your sales, costs and profit.",
  pausedOnlyTurnOn: "Turn it on again",
  pausedOnlyTurningOn: "Turning on…",
  pausedOnlySettings: "Business settings",
  pausedOnlyNeedsSignal: "Turning it on again needs the internet. Connect, then try again. Your entries are all kept.",
};

// PCM first pass (all of it)
const PCM: BusinessNativeCopy = {
  rangeLabel: "Show profit for",
  rangeToday: "Today",
  rangeWeek: "This week",
  rangeMonth: "Month",
  heroToday: "Profit today",
  heroWeek: "Profit this week",
  heroMonth: (month) => `Profit for ${month}`,
  underBy: (amount) => `E short by ${amount}`,
  soldFrom: (amount) => `from ${amount} wey you sell`,
  paidBack: (percent) => `${percent}% don come back`,
  paidBackLabel: "don come back",
  weekTitle: "Profit this week",
  weekUnder: "short",
  weekBarsLabel: (profit, under) => `${profit} ${profit === 1 ? "day" : "days"} wey get profit, ${under} wey short`,
  putInTitle: "Money wey you put inside",
  putInOf: (earned, total) => `${earned} out of ${total}`,
  earnedBackPercent: (percent) => `${percent}% don come back`,
  todayTitle: "Today",
  todaySold: (amount) => `Today · you sell ${amount}`,
  seeAllCount: (n) => `See all ${n}`,
  todayEmpty: "Nothing dey logged for the business today.",
  sold: "Wetin you sell",
  costs: "Costs",
  keepOf100: (amount) => `You dey keep ${amount} from every ₦100 wey you sell`,
  barLabel: "Add sale or cost",
  barExample: EN.barExample,
  editTitle: "Change this entry",
  howPaid: "How dem pay",
  when: "When",
  costOfGoodsNote: "Cost of goods: stock, packaging and goods wey spoil go first comot from your sales, so you go see your gross profit.",
  runningCostNote: "Running cost: e go comot from your profit, but e no be part of wetin the goods cost.",
  delete: "Delete",
  entryGone: "This entry no dey here again. Dem fit don delete am for another phone.",
  deleted: (what, amount) => `${what} ${amount} don delete`,
  deleteProblem: "We no fit delete am just now. Abeg try again.",
  dayTotals: (sales, costs) => `Sales ${sales} · Costs ${costs}`,
  periodLabel: "Which days",
  sentTitle: "Your statement dey come",
  sentBody: (business, email) => `We don email the PDF for ${business} to ${email}. Check your inbox.`,
  sentBusiness: "Business",
  sentDays: "Days",
  sentProfit: "Profit wey dey inside",
  sentAt: "We send am",
  sentToday: (time) => `Today, ${time}`,
  sentLater: "E fit take some minutes. E never reach? Check Spam or Promotions.",
  openEmail: "Open email app",
  backToReport: "Go back to the report",
  dayLabelHint: "Like 6/11/2026 (day, month, year).",
  dayUnreadable: "Write the day like 6/11/2026 (day, month, year).",
  dayReadAs: (day) => `Na ${day}.`,
  rowOn: (name) => name,
  otherLead: "You don already dey use PennyPlan for your own spending? ",
  otherLink: "Use that account instead",
  otherTail: ", so everything go dey one place.",
  otherTitle: "Use your other account?",
  otherBody: "We go sign you out of this new account so you fit sign in with the one wey you dey use before. We no go delete anything.",
  otherAfter: "After you sign in, we go open Settings › I dey run business so you fit add am there.",
  otherCantSee: "We no fit see your other account, so na only you fit tell us.",
  otherGo: "Sign in with my other account",
  otherGoing: "E dey sign you out…",
  otherStay: "Stay here",
  otherNotEmpty: "Some entries for this phone never send finish. Continue here, or sign out from Settings later.",
  pausedOnlyTitle: "Your business don off",
  pausedOnlyBody: "All your business entries still dey. On am again make you see your sales, costs and profit.",
  pausedOnlyTurnOn: "On am again",
  pausedOnlyTurningOn: "E dey on am…",
  pausedOnlySettings: "Business settings",
  pausedOnlyNeedsSignal: "To on am again, you need internet. Connect, then try again. All your entries still dey.",
};

export const businessNativeCopyEnglish: BusinessNativeCopy = EN;
export const businessNativeCopy = (lang: Lang): BusinessNativeCopy => (lang === "PCM" ? PCM : EN);
