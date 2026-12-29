import { friendlyError as webFriendlyError, kindWords as webKindWords, type ErrorLike, type FriendlyMessage, type Lang as ProblemLang } from "@/lib/messages/messages";

import type { Lang } from "./index";

export type { ErrorLike, FriendlyMessage, NextStep } from "@/lib/messages/messages";
export type { Lang } from "./index";

/**
 * The problem messages (`lib/messages/messages.ts`, copied from the web) exist in English and Pidgin only: they have not moved
 * onto the web's language system yet (SPEC_LANGUAGES phase 2, "still to move"). So Yoruba, Igbo and Hausa read them in English,
 * as on the web. When the web moves them, they come through `pnpm shared:pull` and this mapping goes.
 */
export const problemLang = (lang: Lang): ProblemLang => (lang === "PCM" ? "PCM" : "EN");

export const friendlyError = (error: ErrorLike | unknown, lang: Lang = "EN"): FriendlyMessage => webFriendlyError(error, problemLang(lang));

export const kindWords = (key: Parameters<typeof webKindWords>[0], lang: Lang = "EN"): FriendlyMessage => webKindWords(key, problemLang(lang));
