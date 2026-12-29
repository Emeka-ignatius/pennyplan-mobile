import { CRITICAL, EN_LINES } from "@/lib/i18n";
import { businessArea } from "@/lib/i18n/areas/business";
import { debtsArea } from "@/lib/i18n/areas/debts";
import { firstRunArea } from "@/lib/i18n/areas/first-run";
import { homeArea } from "@/lib/i18n/areas/home";
import { onboardingArea } from "@/lib/i18n/areas/onboarding";
import { passkeyArea } from "@/lib/i18n/areas/passkey";
import { settingsArea } from "@/lib/i18n/areas/settings";
import { signInArea } from "@/lib/i18n/areas/sign-in";
import { statementArea } from "@/lib/i18n/areas/statement";
import { tourArea } from "@/lib/i18n/areas/tour";
import { localize, type AnyT, type Area, type ExtractedLine } from "@/lib/i18n/copy";
import { createText, whyNotShown, type Locale } from "@/lib/i18n/text";

import type { Lang } from "./index";

export type { HomeCopy } from "@/lib/messages/copy";
export { homeCopyEnglish } from "@/lib/messages/copy";
export type { SettingsCopy } from "@/lib/messages/settings-copy";
export { settingsCopyEnglish } from "@/lib/messages/settings-copy";

/**
 * The web's words in the person's language, line by line, by the web's own rules (`lib/i18n`, copied): a line shows in the
 * language only when that language's file has it `reviewed` (or `community` and not critical) and the English has not changed
 * since; a `draft`, a stale line or a missing line shows English. Never a key, never a blank.
 *
 * The web fetches a language file in the background; on the phone every file ships inside the app, so each is read the first
 * time it is needed (a `require` inside the function: an English reader never parses one) and the words are there on the first
 * frame, with no flash of English and no network.
 */
export function localeOf(lang: Lang): Locale | null {
  switch (lang) {
    case "PCM":
      return require("../i18n/locales/pcm.json") as Locale;
    case "YO":
      return require("../i18n/locales/yo.json") as Locale;
    case "IG":
      return require("../i18n/locales/ig.json") as Locale;
    case "HA":
      return require("../i18n/locales/ha.json") as Locale;
    default:
      return null;
  }
}

let english: Record<string, ExtractedLine> | null = null;
/** Every English line: the hand-written ones (`en.json`) and the ones taken from the copy files (`en.areas.json`). */
export function englishLines(): Record<string, ExtractedLine> {
  english ??= { ...(EN_LINES as Record<string, ExtractedLine>), ...(require("../i18n/locales/en.areas.json") as Record<string, ExtractedLine>) };
  return english;
}

/** `t(key, params)` for a language: the line when it is fit to show, else English (lib/i18n/text.ts). */
export function textIn(lang: Lang): AnyT {
  return createText(englishLines() as never, localeOf(lang), CRITICAL) as unknown as AnyT;
}

/** Does this key show in the language (rather than falling back to English)? */
export function isShown(lang: Lang, key: string): boolean {
  const locale = localeOf(lang);
  if (!locale) return lang === "EN";
  return whyNotShown(key, englishLines() as never, locale[key], CRITICAL) === null;
}

const cache = new Map<string, object>();

/** An area's copy object in a language: the same shape the screens read, each word from the language when it is fit, else English. */
export function inLanguage<T extends object>(area: Area<T>, lang: Lang): T {
  if (!localeOf(lang)) return area.source;
  const id = `${area.name}:${lang}`;
  let words = cache.get(id) as T | undefined;
  if (!words) {
    words = keepArity(area.source, localize(area, textIn(lang), englishLines()));
    cache.set(id, words);
  }
  return words;
}

/** `localize` gives back functions that take any number of arguments; give each the English function's own `length`, so the object behaves exactly like the English one. */
function keepArity<T>(source: T, words: T): T {
  if (typeof source === "function" && typeof words === "function" && words !== source) {
    Object.defineProperty(words, "length", { value: source.length });
  } else if (source && words && typeof source === "object" && typeof words === "object") {
    for (const key of Object.keys(words)) keepArity((source as Record<string, unknown>)[key], (words as Record<string, unknown>)[key]);
  }
  return words;
}

/**
 * A mobile-only first pass for one language (today only Pidgin, for the areas the web's Pidgin file does not cover yet:
 * business, statement, debts), laid UNDER the web's lines: a key the web's file shows in that language keeps the web's
 * wording; any other key takes the first pass. Never used for Yoruba, Igbo or Hausa (nothing unreviewed is written for them).
 */
export function underWebLines<T extends object>(area: Area<T>, lang: Lang, firstPass: Partial<T>): T {
  const base = inLanguage(area, lang) as Record<string, unknown>;
  const keys = Object.keys(englishLines());
  const webHas = (path: string) => {
    const key = `${area.name}.${path}`;
    if (isShown(lang, key)) return true;
    return keys.some((k) => k.startsWith(`${key}.`) && isShown(lang, k));
  };
  const lay = (target: Record<string, unknown>, pass: Record<string, unknown>, prefix: string): Record<string, unknown> => {
    const out = { ...target };
    for (const [k, v] of Object.entries(pass)) {
      const path = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === "object" && !Array.isArray(v) && target[k] && typeof target[k] === "object") out[k] = lay(target[k] as Record<string, unknown>, v as Record<string, unknown>, path);
      else if (!webHas(path)) out[k] = v;
    }
    return out;
  };
  return lay(base, firstPass as Record<string, unknown>, "") as T;
}

// The web's copy, per area, in the person's language. The names match the copied files' own, so a screen changes only its import.
export const homeCopy = (lang: Lang) => inLanguage(homeArea, lang);
export const settingsCopy = (lang: Lang) => inLanguage(settingsArea, lang);
export const onboardingWords = (lang: Lang) => inLanguage(onboardingArea, lang);
export const tourWords = (lang: Lang) => inLanguage(tourArea, lang);
export const signInWords = (lang: Lang) => inLanguage(signInArea, lang);
export const firstRunWords = (lang: Lang) => inLanguage(firstRunArea, lang);
export const passkeyWords = (lang: Lang) => inLanguage(passkeyArea, lang);
export const webBusinessWords = (lang: Lang) => inLanguage(businessArea, lang);
export const webStatementWords = (lang: Lang) => inLanguage(statementArea, lang);
export const webDebtWords = (lang: Lang) => inLanguage(debtsArea, lang);

export { businessArea, debtsArea, homeArea, onboardingArea, settingsArea, statementArea, tourArea };
