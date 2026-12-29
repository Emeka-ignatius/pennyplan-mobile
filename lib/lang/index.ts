import { isLanguageCode, LANGUAGES, pickableLanguages, type Language, type LanguageCode } from "@/lib/i18n/languages";

/**
 * The person's language in the app: every language the web offers (`lib/i18n/languages.ts`, copied from the web, is the one
 * list). The app shows the same languages as the web's picker, in the same order, with the same `beta` marking, and the same
 * rule for each line: the line in that language when the web's language file has it reviewed (or approved), English otherwise
 * (docs/v2/SPEC_LANGUAGES.md, section 5). Owner decision, 29 Dec 2026.
 *
 * `Lang` is the API's own value (`/v1/me` `language`: EN, PCM, YO, IG, HA), so what the app sends and reads needs no mapping.
 */
export type Lang = LanguageCode;

/** The language to show for what the API (or the phone) has stored. Anything the picker does not offer reads English. */
export const langOf = (language: unknown): Lang => (isLanguageCode(language) && pickableLanguages().some((l) => l.code === language) ? language : "EN");

/** The picker's choices: the web's list, its order and its status (`beta` gets the "still being improved" note). */
export const pickerLanguages = (): Language[] => pickableLanguages();

/** A language's own name ("Yorùbá"), as the web's picker shows it. */
export const nativeNameOf = (lang: Lang): string => LANGUAGES.find((l) => l.code === lang)?.nativeName ?? "English";

/** Is this language still marked beta (the web shows "Still being improved. Some lines are in English." under it)? */
export const isBeta = (lang: Lang): boolean => LANGUAGES.find((l) => l.code === lang)?.status === "beta";
