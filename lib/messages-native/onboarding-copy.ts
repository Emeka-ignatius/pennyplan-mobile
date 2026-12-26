import type { Lang } from "@/lib/messages/messages";
import { onboardingCopy, type OnboardingCopy } from "@/lib/messages/onboarding-copy";
import { tourCopy } from "@/lib/messages/tour-copy";

/**
 * Everything first-run setup and the Home tour say in the app, in English and Pidgin.
 *
 * English is the web's `lib/messages/onboarding-copy.ts` (checksum-locked, never edited here) plus the few mobile-only
 * lines below. Pidgin: the web's reviewed lines (`penny-plan/lib/i18n/locales/pcm.json`, "onboarding.*" and "tour.*",
 * all marked "reviewed" there) are written out here, because the app does not carry the web's locale files. Lines
 * marked `// PCM first pass` are new (the business paths, the use question, and the mobile-only lines): they need a
 * native speaker's review before launch. Each mobile-only line is to move to the web's `lib/messages` later.
 *
 * Same rules as `lib/messages`: plain, kind, no jargon, no blame (onboarding-copy.test.ts).
 */
export interface OnboardingNative {
  /** the label over the read-back card on the first-spend step (P1-Onboard4) */
  checkThenLog: string;
  /** first-spend step with no signal: there is no read-back, and "Log it" still saves on the phone */
  firstOffline: string;
  /** read by a screen reader while the typed words are being read */
  firstReading: string;
  /** the Home tour (P1-HomeTour, DESIGN.md "land on Home with a coach-mark") */
  homeTourTitle: string;
  homeTourBody: string;
  tourSkip: string;
  tourDone: string;
  tourDialogLabel: string;
}

export type OnboardingText = OnboardingCopy & OnboardingNative;

const NATIVE_EN: OnboardingNative = {
  checkThenLog: "Check it, then log it",
  firstOffline: "No connection right now. Log it anyway: it stays on your phone and sends when you're back online.",
  firstReading: "Reading what you typed…",
  homeTourTitle: "Log your first spend.",
  homeTourBody: "Try “airtime 500”. You check it before it saves.",
  tourSkip: tourCopy.skip,
  tourDone: tourCopy.done,
  tourDialogLabel: tourCopy.dialogLabel,
};

const EN: OnboardingText = { ...onboardingCopy, ...NATIVE_EN };

const PCM: OnboardingText = {
  stepOf: (n, total) => `${n} of ${total}`,
  back: "Back",
  continue: "Continue",
  saving: "E dey save…",
  couldNotSave: "We no fit save am just now. Wetin you choose still dey here. Check your network and try again.",

  nameTitle: "Wetin we go dey call you?",
  nameLabel: "Your first name",
  namePlaceholder: "Ada",
  nameNeeded: "Put your first name make we fit greet you.",
  languageTitle: "Which language you like pass?",
  languageHint: "You fit talk to PennyPlan with am. You fit change am anytime.",
  // each language's own name and a sample in that language: never translated (that is how a speaker recognises it)
  languages: onboardingCopy.languages,

  useTitle: "Wetin you go use PennyPlan for?", // PCM first pass
  useHint: "You fit change am later for Settings.", // PCM first pass
  useNeeded: "Pick one make you fit continue.", // PCM first pass
  uses: {
    PERSONAL: { label: "My spending", hint: "My own money" }, // PCM first pass
    BUSINESS: { label: "My business", hint: "Wetin I dey sell and spend" }, // PCM first pass
    BOTH: { label: "Both", hint: "Dem go dey separate" }, // PCM first pass
  },

  // the business paths (built by the Business agent; here so every line exists in both languages) — PCM first pass
  bizTitle: "Tell us about your business.",
  bizHint: "Just name to start. You fit change dem later for Settings.",
  bizName: "Business name",
  bizNamePlaceholder: onboardingCopy.bizNamePlaceholder,
  bizStarted: "When you start?",
  bizMoney: "Money wey you put to start",
  bizMoneyHint: "Your own money wey enter the business. Leave am empty if you wan add am later.",
  bizMoneyPlaceholder: "No be must",
  bizTrust: "PennyPlan dey only keep the record. E no dey hold your money.",
  bizNeedsConnection: "We need network to set up your business. Your answers still dey here.",
  bizAlready: (name) => (name ? `${name} don set up.` : "Your business don set up."),

  moneyTitle: "Now, your own money.", // PCM first pass
  moneyHint: "E go dey separate from the business. Pick how e dey enter.", // PCM first pass
  moneyWhere: "Where e dey stay (no be must)", // PCM first pass
  moneyMore: "Show more places", // PCM first pass

  saleTitleLead: "Now write your ", // PCM first pass
  saleTitleAccent: "first sale.", // PCM first pass
  saleHint: "Something wey you sell today, or cost. Type am or just talk am.", // PCM first pass
  saleKind: "Sale or cost", // PCM first pass
  saleTab: "Sale", // PCM first pass
  costTab: "Cost", // PCM first pass
  saleLabel: "Wetin you sell?", // PCM first pass
  costLabel: "Wetin you spend for?", // PCM first pass
  // what to type: the entry reader knows these as they are, so they are not translated
  salePlaceholder: onboardingCopy.salePlaceholder,
  costPlaceholder: onboardingCopy.costPlaceholder,
  costFor: "Wetin the cost be for?", // PCM first pass
  costForNeeded: "Pick wetin this cost be for.", // PCM first pass
  saleNeedsAmount: "Add one amount, like sold 15000.", // PCM first pass

  incomeTitle: (name) => (name ? `How money dey enter, ${name}?` : "How money dey enter?"),
  incomeHint: "Dis one dey help us work out wetin you fit spend. Pick di one wey near. You fit change am later.",
  income: {
    DAILY: { label: "Every day", hint: "Business, okada, daily work" },
    WEEKLY: { label: "Every week", hint: "Weekly pay or contract work" },
    MONTHLY: { label: "Every month", hint: "Monthly salary" },
    IRREGULAR: { label: "E dey change", hint: "Side gigs, allowance, mix" },
  },

  channelsTitle: "Where your money dey stay?",
  channelsHint: "Pick all wey fit. We no go connect to dem, e just dey help you tag every spend.",
  groupWallets: "Wallets",
  groupBanks: "Banks",
  groupOff: "Outside di app",
  addAnother: "Add anoda one",
  addPlaceholder: { WALLET: "Give am name, like Paga", BANK: "Give am name, like Globus Bank", OFF: "Give am name, like thrift group" },
  addButton: "Add",
  addNeedsName: "Give am name wey get at least 2 letters.",
  picked: (names) => (names.length === 0 ? "You never pick anything. You fit add dem later." : `You don pick ${names.length} · ${names.slice(0, 4).join(", ")}${names.length > 4 ? "…" : ""}`),
  finish: "Finish setup",
  finishing: "E dey set up…",

  welcome: (name) => (name ? `You don enter, ${name}` : "You don enter"),
  firstTitle: "Now write your first spend.",
  firstTitleLead: "Now write your ",
  firstTitleAccent: "first spend.",
  firstHint: "Anything wey you pay for today. Type am or just use di mic talk am.",
  firstLabel: "Wetin you spend for?",
  firstPlaceholder: onboardingCopy.firstPlaceholder,
  speak: "Talk am",
  tryOne: "Or try one of dese",
  examples: onboardingCopy.examples,
  logIt: "Write am",
  logging: "Dey write…",
  later: "I go do am later",
  needsAmount: "Add amount, like bus 300.",
  today: "Today",
  trust: "Na only you fit see your entries. We no dey hold or move your money.",
  whatsappNext: "Next time you fit send am for WhatsApp too.", // PCM first pass (not in the web's pcm.json yet)
  trustShort: "Na only you fit see your entries.",

  checkThenLog: "Check am, then write am", // PCM first pass
  firstOffline: "Network no dey now. Still write am: e go stay for your phone and send when network come back.", // PCM first pass
  firstReading: "E dey read wetin you type…", // PCM first pass
  homeTourTitle: "Write your first spend.", // PCM first pass
  homeTourBody: "Try “airtime 500”. You go check am before e save.", // PCM first pass
  tourSkip: "Skip tour",
  tourDone: "I don hear",
  tourDialogLabel: "Quick tour",
};

/** The setup words for a language. Only English and Pidgin exist in the app (spec 13.3); anything else reads English. */
export const onboardingText = (lang: Lang): OnboardingText => (lang === "PCM" ? PCM : EN);

/** The app's two languages, from what a person chose (YO, IG and HA are not offered yet, so they read English). */
export const langOf = (language: string | null | undefined): Lang => (language === "PCM" ? "PCM" : "EN");
