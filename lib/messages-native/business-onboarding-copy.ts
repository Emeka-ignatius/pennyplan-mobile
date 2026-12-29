import type { Lang } from "@/lib/lang";
import { SELLS_NAME, type BusinessSells } from "@/lib/business/business-sells";

/**
 * The words of the business setup the designer drew (B3-Start, B2-SetupBusiness, B3-Channels, B3-BothStep3, B3-SettingUp,
 * B2-FirstSale, B3-BusinessTour), the "What you sell" question wherever it is asked (setup, Settings › Your business, the one-time
 * card on Business Home), and the display names of what a business sells and of the Add sheet's sale suggestions.
 *
 * Owner decision, 29 Dec 2026: "What you sell" is REQUIRED (the artboard says optional); Other is the way out. So the setup hint
 * says the name AND what you sell are needed, not "Only the name is needed".
 *
 * Mobile-only for now, to move to the web's `lib/messages` later. English and Pidgin only: every other language reads English
 * (root CLAUDE.md, never written here). EVERY Pidgin line is a first pass and needs a native speaker's review.
 */
export interface BusinessOnboardingCopy {
  // B2-SetupBusiness
  /** the line under "Tell us about your business." */
  setupHint: string;
  sellsLabel: string;
  /** under the chips while nothing is picked: why Continue waits */
  sellsHint: string;
  /** the names of the seven chips (shared `BUSINESS_SELLS` order) */
  sellsNames: Record<BusinessSells, string>;
  /** " (optional)" after "Money you put in to start" */
  optional: string;
  moneySkip: string;
  /** Settings: a business turned on with nothing picked */
  sellsNeeded: string;

  // B3-Channels (My business, 3 of 4)
  placesTitle: string;
  placesHint: string;

  // B3-BothStep3 (Both, 3 of 4)
  bothTitle: string;
  bothIn: string;
  bothInHint: string;
  bothWhere: string;
  bothWhereHint: string;

  // B3-SettingUp
  settingUpTitle: (business: string, name: string | null) => string;
  settingUpHint: string;
  settingUpCategories: string;
  settingUpHome: string;
  settingUpReady: string;
  /** the preview card (decorative: a screen reader skips it) */
  settingUpProfit: string;
  settingUpSoFar: (amount: string) => string;
  settingUpNoSales: string;
  /** what a person might type, never translated */
  settingUpExample: string;

  // B2-FirstSale
  saleSetUp: (business: string) => string;
  saleSkip: string;

  // B3-BusinessTour (one card on the quick-capture bar of Business Home)
  tourTitle: string;
  tourBody: string;

  // A business set up before the question existed: asked once, on Business Home; logging is never blocked
  askTitle: (business: string) => string;
  askBody: string;
  askSave: string;
  askSaving: string;
  askLater: string;
  askSaved: string;
  askNeedsConnection: string;
}

const firstName = (name: string | null) => (name ?? "").trim().split(/\s+/)[0] ?? "";

const EN: BusinessOnboardingCopy = {
  setupHint: "Just the name and what you sell. Change them later.",
  sellsLabel: "What you sell",
  sellsHint: "Pick the closest one. Not here? Pick Other.",
  sellsNames: { ...SELLS_NAME },
  optional: "(optional)",
  moneySkip: "Skip, add it later",
  sellsNeeded: "Pick what you sell. Not here? Pick Other.",

  placesTitle: "Where do your sales and costs go?",
  placesHint: "Where customers pay you, and where you pay suppliers from. We won't connect to them, it just helps you tag each sale and cost.",

  bothTitle: "Money in, and where it lives",
  bothIn: "How money comes in",
  bothInHint: "This sets what's safe for you to spend.",
  bothWhere: "Where your money lives",
  bothWhereHint: "Pick all that apply, business and personal.",

  settingUpTitle: (business, name) => (firstName(name) ? `Getting ${business} ready, ${firstName(name)}` : `Getting ${business} ready`),
  settingUpHint: "Putting your sales places and business categories in place.",
  settingUpCategories: "Setting up your business categories",
  settingUpHome: "Building your business home",
  settingUpReady: "You're set. Log your first sale",
  settingUpProfit: "Profit today",
  settingUpSoFar: (amount) => `${amount} so far`,
  settingUpNoSales: "No sales yet",
  settingUpExample: "sold 5 packs 12500",

  saleSetUp: (business) => `${business} is set up`,
  saleSkip: "Skip for now",

  tourTitle: "Log a sale the way you'd say it.",
  tourBody: "Try “sold 5 packs 12500”. You check it before it saves.",

  askTitle: (business) => `What does ${business} sell?`,
  askBody: "Pick one and we'll suggest items when you log a sale. Not here? Pick Other.",
  askSave: "Save",
  askSaving: "Saving…",
  askLater: "Not now",
  askSaved: "Saved. Your Sale tab now has suggestions.",
  askNeedsConnection: "We need a connection to save this. Logging still works.",
};

const PCM: BusinessOnboardingCopy = {
  setupHint: "Na only the name and wetin you dey sell. You fit change dem later.",
  sellsLabel: "Wetin you dey sell",
  sellsHint: "Pick the one wey near. E no dey here? Pick Other.",
  sellsNames: { FOOD: "Food", FASHION: "Fashion", BEAUTY: "Beauty", PHONES_GADGETS: "Phones & gadgets", PROVISIONS: "Provisions", SERVICES: "Services", OTHER: "Other" },
  optional: "(no be must)",
  moneySkip: "Skip am, add am later",
  sellsNeeded: "Pick wetin you dey sell. E no dey here? Pick Other.",

  placesTitle: "Where your sales and costs dey go?",
  placesHint: "Where customers dey pay you, and where you dey pay suppliers from. We no go connect to dem, e just dey help you tag every sale and cost.",

  bothTitle: "Money wey dey enter, and where e dey stay",
  bothIn: "How money dey enter",
  bothInHint: "E dey show wetin safe for you to spend.",
  bothWhere: "Where your money dey stay",
  bothWhereHint: "Pick all wey fit, business and your own.",

  settingUpTitle: (business, name) => (firstName(name) ? `We dey arrange ${business}, ${firstName(name)}` : `We dey arrange ${business}`),
  settingUpHint: "We dey put your sales places and business categories for their place.",
  settingUpCategories: "We dey set up your business categories",
  settingUpHome: "We dey build your business home",
  settingUpReady: "You don ready. Write your first sale",
  settingUpProfit: "Profit today",
  settingUpSoFar: (amount) => `${amount} so far`,
  settingUpNoSales: "No sale yet",
  settingUpExample: "sold 5 packs 12500",

  saleSetUp: (business) => `${business} don set up`,
  saleSkip: "Skip am for now",

  tourTitle: "Write sale the way you go talk am.",
  tourBody: "Try “sold 5 packs 12500”. You go check am before e save.",

  askTitle: (business) => `Wetin ${business} dey sell?`,
  askBody: "Pick one and we go suggest things when you write sale. E no dey here? Pick Other.",
  askSave: "Save am",
  askSaving: "E dey save…",
  askLater: "No be now",
  askSaved: "E don save. Your Sale tab don get suggestions.",
  askNeedsConnection: "We need network to save this one. You fit still write your sales.",
};

export const businessOnboardingCopy = (lang: Lang): BusinessOnboardingCopy => (lang === "PCM" ? PCM : EN);

/**
 * The display name of one sale suggestion (`SALE_SUGGESTIONS` in lib/business/business-sells.ts, English). It goes through here
 * so it can be translated later; a translated name is what is saved as the sale's words. No Pidgin names yet: the English ones
 * are what people say ("Jollof rice", "Puff-puff"), so Pidgin keeps them until the owner's review gives others.
 */
const SUGGESTION_NAMES: Partial<Record<Lang, Readonly<Record<string, string>>>> = {};

export const suggestionName = (lang: Lang, item: string): string => SUGGESTION_NAMES[lang]?.[item] ?? item;
