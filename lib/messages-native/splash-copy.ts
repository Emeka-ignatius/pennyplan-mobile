import type { Lang } from "@/lib/messages/messages";

/**
 * Words for the animated splash (P1-Splash): the money chips that drift into the logo, and the hint that a tap skips
 * the intro. The chips are examples of what people log, not real figures, and are hidden from screen readers (they are
 * decoration; the splash reads as "Loading"). The splash shows before anyone has chosen a language, so it uses English;
 * the Pidgin lines are a first pass for later and need a native speaker's review. Mobile-only for now.
 */
export interface SplashChip {
  label: string;
  /** a money channel (drawn white with its channel dot) or a logged amount (drawn soft orange) */
  kind: "channel" | "amount";
}

export interface SplashCopy {
  /** the six chips, in the artboard's order: top left, top right, low left, low right, middle left, middle right */
  chips: readonly [SplashChip, SplashChip, SplashChip, SplashChip, SplashChip, SplashChip];
  /** screen-reader hint on the splash while the intro plays */
  skipHint: string;
}

const EN: SplashCopy = {
  chips: [
    { label: "OPay", kind: "channel" },
    { label: "rice ₦4,500", kind: "amount" },
    { label: "Cash", kind: "channel" },
    { label: "bus 300", kind: "amount" },
    { label: "GTBank", kind: "channel" },
    { label: "+₦20,000", kind: "amount" },
  ],
  skipHint: "Tap to skip the intro",
};

const PCM: SplashCopy = {
  ...EN,
  skipHint: "Tap am to skip the intro",
};

export const splashCopy = (lang: Lang): SplashCopy => (lang === "PCM" ? PCM : EN);
export const splashCopyEnglish = EN;
