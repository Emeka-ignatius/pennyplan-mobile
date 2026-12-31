import type { BusinessCategory } from "@/lib/business/business-fields";
import type { Lang } from "@/lib/lang";

/**
 * The words of the business screens as the designer drew them (B1-BusinessHome, B1-AddSale/-AddCost/-AddCapital/-AddDraw,
 * B1-BusinessSaved, B1-BusinessActivity, B2-Report). Where these differ from the web's `lib/messages/business-copy.ts`
 * ("Put in" / "Took out" for "Capital" / "Taken out", "Gas & fuel" for "Utilities", one "Save sale" button for "Log it"), the
 * phone follows the artboards (owner, Dec 2026) and the web is to follow; the list is in the branch report.
 *
 * Mobile-only for now, to move to the web's `lib/messages` later. Same rules: PennyPlan only keeps the record, no jargon, no
 * blame, a loss is "under by", never red words. EVERY Pidgin line is a first pass and needs a native speaker's review.
 */
/** Every cost category the API accepts (eighteen since 30 Dec 2026), so a new one cannot be left without a name. */
export type CostName = BusinessCategory;
export type PacePart = "early" | "mid" | "late";

export interface BusinessScreenCopy {
  // Home
  heroThisMonth: string;
  seeAll: string;
  speakSaleOrCost: string;
  weekClosed: string;
  tipLabel: string;
  tipBackBy: (when: string) => string;
  paceWhen: (part: PacePart, month: string) => string;
  tipAllBack: string;
  firstTitle: string;
  firstBody: string;
  // the add sheet
  tabPutIn: string;
  tabTookOut: string;
  hintSale: string;
  hintCost: string;
  hintPutIn: string;
  hintTookOut: string;
  exampleSale: string;
  exampleCost: string;
  examplePutIn: string;
  exampleTookOut: string;
  speakInstead: string;
  stopSpeaking: string;
  filledFromWords: string;
  amountLabel: string;
  putInAmountLabel: string;
  whatSold: string;
  newItem: string;
  newItemLabel: string;
  newItemAdd: string;
  howTheyPaid: string;
  howYouPaid: string;
  costFor: string;
  costNames: Record<CostName, string>;
  costPick: string;
  cogsLead: string;
  cogsBody: string;
  runningLead: string;
  runningBody: string;
  sourceLabel: string;
  sources: readonly string[];
  putInLead: string;
  putInBody: (after: string) => string;
  putInBodyPlain: string;
  drawWhyLabel: string;
  drawWhy: readonly string[];
  drawAlsoTitle: string;
  drawTwinTitle: string;
  drawTwinChannel: string;
  drawNote: string;
  whenLabel: string;
  whenToday: (time: string) => string;
  whenYesterday: (time: string) => string;
  whenDay: (day: string, time: string) => string;
  change: string;
  saveSale: string;
  saveCost: string;
  savePutIn: string;
  saveTookOut: string;
  saveChange: string;
  onlyYou: string;
  saved: (what: string, amount: string) => string;
  kindSaleShort: string;
  kindPutInShort: string;
  kindTookOutShort: string;
  // activity
  newestFirst: (business: string) => string;
  filterLabel: string;
  filterAll: string;
  filterSales: string;
  filterCosts: string;
  filterIn: string;
  filterOut: string;
  dayProfit: (amount: string) => string;
  noMatch: string;
  // the report
  reportRangeLabel: string;
  rangeThisWeek: string;
  rangeThisMonth: string;
  rangeLastMonth: string;
  rangeAllTime: string;
  leadWeek: (business: string) => string;
  leadMonthSoFar: (month: string, business: string) => string;
  leadMonth: (month: string, business: string) => string;
  leadSince: (day: string, business: string) => string;
  leadProfit: (amount: string) => string;
  leadKeep: (amount: string) => string;
  leadUnder: (amount: string) => string;
  rowSold: string;
  rowStockUsed: string;
  rowRunning: string;
  rowRunningHint: string;
  rowProfit: string;
  rowKeep: string;
  keepOf: (amount: string) => string;
  costsWent: string;
  bestDay: string;
  slowDay: string;
  dayProfitShort: (amount: string) => string;
  soldMost: string;
  soldMostNote: string;
  tipLead: string;
  tipStock: (amount: string) => string;
  emailStatement: string;
  emailNote: string;
  allTimeTooLong: string;
  // Business settings (B2-BusinessSettings)
  settingsTitle: string;
  trackOwnToo: string;
  useNoteBoth: string;
  useNotePersonal: string;
  turnOffHint: string;
  // the "Business mode is new" picture (B2-Announce): sample figures, drawn as a picture
  bannerBrand: string;
  bannerBusiness: string;
  bannerProfit: string;
  bannerAmount: string;
  bannerToday: (amount: string) => string;
  bannerChat: (typed: string) => string;
  bannerTime: string;
  /** B2-FirstSale: the label on what the words were read as */
  weRead: string;
}

const EN: BusinessScreenCopy = {
  heroThisMonth: "Profit this month",
  seeAll: "See all",
  speakSaleOrCost: "Speak a sale or cost",
  weekClosed: "closed",
  tipLabel: "Penny's tip:",
  tipBackBy: (when) => `at this pace it's all back by ${when}.`,
  paceWhen: (part, month) => (part === "mid" ? `mid-${month}` : `${part} ${month}`),
  tipAllBack: "everything you put in has come back.",
  firstTitle: "Log your first sale",
  firstBody: "Something you sold today, or a cost. Type it or just say it, and your profit shows here.",
  tabPutIn: "Put in",
  tabTookOut: "Took out",
  hintSale: "Money your customers paid you.",
  hintCost: "Money the business spent.",
  hintPutIn: "Money you put in from your own pocket.",
  hintTookOut: "Money you took out of the business for yourself.",
  exampleSale: "sold 5 jollof packs 12500",
  exampleCost: "rice and oil 20000",
  examplePutIn: "put in 50k",
  exampleTookOut: "took 15k for rent",
  speakInstead: "Speak it instead",
  stopSpeaking: "Done speaking",
  filledFromWords: "Filled in from your words",
  amountLabel: "Amount (₦)",
  putInAmountLabel: "Money you put in (₦)",
  whatSold: "What was sold",
  newItem: "New item",
  newItemLabel: "What did you sell?",
  newItemAdd: "Add",
  howTheyPaid: "How they paid",
  howYouPaid: "How you paid",
  costFor: "What was it for?",
  // The eight added 30 Dec 2026 use the web's names (lib/messages/business-copy.ts).
  costNames: {
    STOCK: "Stock",
    PACKAGING: "Packaging",
    TRANSPORT: "Transport",
    DELIVERY: "Delivery & dispatch",
    UTILITIES: "Gas & fuel",
    ELECTRICITY: "Light & power",
    DATA_AIRTIME: "Data & airtime",
    RENT: "Rent",
    STAFF: "Staff",
    REPAIRS: "Repairs",
    EQUIPMENT: "Equipment",
    SUPPLIES: "Supplies",
    MARKETING: "Marketing",
    WATER: "Water",
    LEVIES: "Levies & tax",
    FEES: "Fees",
    SPOILAGE: "Spoilage",
    OTHER: "Other",
  },
  costPick: "Pick what this cost was for.",
  cogsLead: "Cost of goods.",
  cogsBody: "Stock, packaging and spoilt stock come off your sales first, so you see your gross profit.",
  runningLead: "Running cost.",
  runningBody: "It comes off your profit, but not off the cost of what you sold.",
  sourceLabel: "Where did it come from?",
  sources: ["My savings", "Salary", "Family loan", "Ajo payout", "Other"],
  putInLead: "This is not profit.",
  putInBody: (after) => `It isn't a sale either. It adds to what the business has to earn back: ${after} after this.`,
  putInBodyPlain: "It isn't a sale either. It adds to what the business has to earn back.",
  drawWhyLabel: "What was it for? (optional)",
  drawWhy: ["For myself", "Rent", "Family"],
  drawAlsoTitle: "It also shows on your personal side",
  drawTwinTitle: "From my business",
  drawTwinChannel: "Personal",
  drawNote: "Your profit stays the same. Only the cash the business should have goes down.",
  whenLabel: "When",
  whenToday: (time) => `Today, ${time}`,
  whenYesterday: (time) => `Yesterday, ${time}`,
  whenDay: (day, time) => `${day}, ${time}`,
  change: "Change",
  saveSale: "Save sale",
  saveCost: "Save cost",
  savePutIn: "Save money put in",
  saveTookOut: "Save money taken out",
  saveChange: "Save changes",
  onlyYou: "Only you can see your entries.",
  saved: (what, amount) => `${what} ${amount} saved`,
  kindSaleShort: "Sale",
  kindPutInShort: "Money put in",
  kindTookOutShort: "Took out",
  newestFirst: (business) => `${business} · newest first`,
  filterLabel: "Show",
  filterAll: "All",
  filterSales: "Sales",
  filterCosts: "Costs",
  filterIn: "Money in",
  filterOut: "Money out",
  dayProfit: (amount) => `+${amount} profit`,
  noMatch: "Nothing like that yet. Pick another filter or tap Add.",
  reportRangeLabel: "Which days",
  rangeThisWeek: "This week",
  rangeThisMonth: "This month",
  rangeLastMonth: "Last month",
  rangeAllTime: "All time",
  leadWeek: (business) => `This week, ${business} made`,
  leadMonthSoFar: (month, business) => `In ${month} so far, ${business} made`,
  leadMonth: (month, business) => `In ${month}, ${business} made`,
  leadSince: (day, business) => `Since you started on ${day}, ${business} made`,
  leadProfit: (amount) => `${amount} profit`,
  leadKeep: (amount) => `You kept ${amount} of every ₦100 you sold.`,
  leadUnder: (amount) => `costs came to more than sales: under by ${amount}.`,
  rowSold: "Sold",
  rowStockUsed: "Stock and packs used",
  rowRunning: "Running costs",
  rowRunningHint: "Gas, transport and the rest",
  rowProfit: "Profit",
  rowKeep: "You keep",
  keepOf: (amount) => `${amount} of every ₦100`,
  costsWent: "Where the costs went",
  bestDay: "Best day",
  slowDay: "Slowest day",
  dayProfitShort: (amount) => `${amount} profit`,
  soldMost: "What sold most",
  soldMostNote: "From the words in your sales, like “jollof packs”.",
  tipLead: "Penny's tip.",
  tipStock: (amount) => `Stock and packs took ${amount} of every ₦100 you sold. Buying in bigger lots could leave more for you.`,
  emailStatement: "Email me the PDF statement",
  emailNote: "It goes to the email on your account. A record of what you logged, not accounting or tax advice.",
  allTimeTooLong: "A statement covers up to a year. Pick a shorter time to have it emailed.",
  settingsTitle: "Your business",
  trackOwnToo: "Track your own spending too",
  useNoteBoth: "Your own money shows next to the business. Past money you took out is already there as income.",
  useNotePersonal: "Your business can be paused instead, so its entries stay saved. Nothing is deleted.",
  turnOffHint: "Hides the business. Entries are kept.",
  bannerBrand: "PennyPlan",
  bannerBusiness: "Business",
  bannerProfit: "Profit this month",
  bannerAmount: "₦65,200",
  bannerToday: (amount) => `+${amount} today`,
  bannerChat: (typed) => `b sold ${typed}`,
  bannerTime: "10:41 ✓✓",
  weRead: "We read",
};

// PCM first pass (all of it)
const PCM: BusinessScreenCopy = {
  heroThisMonth: "Profit this month",
  seeAll: "See all",
  speakSaleOrCost: "Talk the sale or cost",
  weekClosed: "close",
  tipLabel: "Penny tip:",
  tipBackBy: (when) => `as e dey go so, everything go don come back by ${when}.`,
  paceWhen: (part, month) => (part === "early" ? `early ${month}` : part === "mid" ? `middle of ${month}` : `end of ${month}`),
  tipAllBack: "everything wey you put inside don come back.",
  firstTitle: "Log your first sale",
  firstBody: "Something wey you sell today, or cost. Type am or just talk am, and your profit go show here.",
  tabPutIn: "Put in",
  tabTookOut: "Comot",
  hintSale: "Money wey your customers pay you.",
  hintCost: "Money wey the business spend.",
  hintPutIn: "Money wey you put inside from your own pocket.",
  hintTookOut: "Money wey you comot from the business for yourself.",
  exampleSale: EN.exampleSale,
  exampleCost: EN.exampleCost,
  examplePutIn: EN.examplePutIn,
  exampleTookOut: EN.exampleTookOut,
  speakInstead: "Talk am instead",
  stopSpeaking: "I don finish talk",
  filledFromWords: "We fill am from your words",
  amountLabel: "Amount (₦)",
  putInAmountLabel: "Money wey you put inside (₦)",
  whatSold: "Wetin you sell",
  newItem: "New item",
  newItemLabel: "Wetin you sell?",
  newItemAdd: "Add am",
  howTheyPaid: "How dem pay",
  howYouPaid: "How you pay",
  costFor: "Wetin you use am do?",
  // The eight added 30 Dec 2026 are a first pass like the rest: native speaker to review.
  costNames: {
    STOCK: "Stock",
    PACKAGING: "Packaging",
    TRANSPORT: "Transport",
    DELIVERY: "Delivery & dispatch",
    UTILITIES: "Gas & fuel",
    ELECTRICITY: "Light",
    DATA_AIRTIME: "Data & airtime",
    RENT: "Rent",
    STAFF: "Workers",
    REPAIRS: "Repair",
    EQUIPMENT: "Equipment",
    SUPPLIES: "Supplies",
    MARKETING: "Advert",
    WATER: "Water",
    LEVIES: "Levy & tax",
    FEES: "Charges",
    SPOILAGE: "Goods wey spoil",
    OTHER: "Other",
  },
  costPick: "Pick wetin this cost na for.",
  cogsLead: "Cost of goods.",
  cogsBody: "Stock, packaging and goods wey spoil go first comot from your sales, so you go see your gross profit.",
  runningLead: "Running cost.",
  runningBody: "E go comot from your profit, but e no be part of wetin the goods cost.",
  sourceLabel: "Where e come from?",
  sources: ["My savings", "Salary", "Family loan", "Ajo money", "Other"],
  putInLead: "This one no be profit.",
  putInBody: (after) => `E no be sale too. E add to wetin the business go need make back: ${after} after this.`,
  putInBodyPlain: "E no be sale too. E add to wetin the business go need make back.",
  drawWhyLabel: "Wetin you use am do? (no be must)",
  drawWhy: ["For myself", "Rent", "Family"],
  drawAlsoTitle: "E go also show for your own side",
  drawTwinTitle: "From my business",
  drawTwinChannel: "My own",
  drawNote: "Your profit no go change. Na only the cash wey the business suppose get go reduce.",
  whenLabel: "When",
  whenToday: (time) => `Today, ${time}`,
  whenYesterday: (time) => `Yesterday, ${time}`,
  whenDay: (day, time) => `${day}, ${time}`,
  change: "Change",
  saveSale: "Save the sale",
  saveCost: "Save the cost",
  savePutIn: "Save money wey you put",
  saveTookOut: "Save money wey you comot",
  saveChange: "Save the changes",
  onlyYou: "Na only you fit see your entries.",
  saved: (what, amount) => `${what} ${amount} don save`,
  kindSaleShort: "Sale",
  kindPutInShort: "Money wey you put",
  kindTookOutShort: "Wetin you comot",
  newestFirst: (business) => `${business} · the new ones first`,
  filterLabel: "Show",
  filterAll: "All",
  filterSales: "Sales",
  filterCosts: "Costs",
  filterIn: "Money wey enter",
  filterOut: "Money wey comot",
  dayProfit: (amount) => `+${amount} profit`,
  noMatch: "Nothing like that one yet. Pick another filter or tap Add.",
  reportRangeLabel: "Which days",
  rangeThisWeek: "This week",
  rangeThisMonth: "This month",
  rangeLastMonth: "Last month",
  rangeAllTime: "From start",
  leadWeek: (business) => `This week, ${business} make`,
  leadMonthSoFar: (month, business) => `For ${month} so far, ${business} make`,
  leadMonth: (month, business) => `For ${month}, ${business} make`,
  leadSince: (day, business) => `Since you start on ${day}, ${business} make`,
  leadProfit: (amount) => `${amount} profit`,
  leadKeep: (amount) => `You keep ${amount} from every ₦100 wey you sell.`,
  leadUnder: (amount) => `costs pass sales: e short by ${amount}.`,
  rowSold: "Wetin you sell",
  rowStockUsed: "Stock and packs wey you use",
  rowRunning: "Running costs",
  rowRunningHint: "Gas, transport and the rest",
  rowProfit: "Profit",
  rowKeep: "You dey keep",
  keepOf: (amount) => `${amount} from every ₦100`,
  costsWent: "Where the costs go",
  bestDay: "Best day",
  slowDay: "Day wey e slow pass",
  dayProfitShort: (amount) => `${amount} profit`,
  soldMost: "Wetin sell pass",
  soldMostNote: "From the words for your sales, like “jollof packs”.",
  tipLead: "Penny tip.",
  tipStock: (amount) => `Stock and packs take ${amount} from every ₦100 wey you sell. To buy plenty at once fit leave more for you.`,
  emailStatement: "Email me the PDF statement",
  emailNote: "E go go the email wey dey your account. Na record of wetin you log, e no be accounting or tax advice.",
  allTimeTooLong: "One statement fit cover only one year. Pick shorter time make we email am.",
  settingsTitle: "Your business",
  trackOwnToo: "Track your own spending too",
  useNoteBoth: "Your own money go show beside the business. Money wey you don comot before don already dey there as income.",
  useNotePersonal: "You fit off the business instead, so all its entries go still dey. We no go delete anything.",
  turnOffHint: "E go hide the business. All the entries go still dey.",
  bannerBrand: "PennyPlan",
  bannerBusiness: "Business",
  bannerProfit: "Profit this month",
  bannerAmount: "₦65,200",
  bannerToday: (amount) => `+${amount} today`,
  bannerChat: (typed) => `b sold ${typed}`,
  bannerTime: "10:41 ✓✓",
  weRead: "We read am",
};

export const businessScreenCopyEnglish: BusinessScreenCopy = EN;
export const businessScreenCopy = (lang: Lang): BusinessScreenCopy => (lang === "PCM" ? PCM : EN);
