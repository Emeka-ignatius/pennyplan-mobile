import { KEYPAD_K_MULTIPLIER } from "@/components/ui/pending-decisions";
import { parseNairaInput } from "@/lib/money";

/**
 * The amount keypad's maths (SPEC 13.1 item 8), kept pure so it is tested on its own.
 *
 * What a person has typed is held as a string of WHOLE-NAIRA digits ("4500"), exactly as they see it, and turned into
 * integer kobo only through `lib/money.ts` (`parseNairaInput`). There is never a float anywhere: the keypad has no
 * decimal point, and "k" appends zeros instead of multiplying a number.
 */
export type KeypadKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "000" | "k" | "back";

/** "k" adds as many zeros as the multiplier has (1,000 -> "000"). */
const K_ZEROS = String(KEYPAD_K_MULTIPLIER).slice(1);

/** Integer kobo for what is typed, or null when nothing (or only zero) is typed. */
export function digitsToKobo(digits: string): number | null {
  const parsed = parseNairaInput(digits);
  return parsed.ok ? parsed.kobo : null;
}

/** Whole-naira digits for an amount already saved (editing a budget or a debt). Any kobo part is not shown on the keypad. */
export function koboToDigits(kobo: number | null | undefined): string {
  if (!kobo || kobo <= 0 || !Number.isSafeInteger(kobo)) return "";
  return String(Math.floor(kobo / 100));
}

/**
 * What the digits become after one key. A key that would make the amount too large for PennyPlan to keep (the
 * `lib/money.ts` limit) is ignored, so the amount on screen is always one that can be saved. No leading zeros.
 */
export function pressKey(digits: string, key: KeypadKey): string {
  if (key === "back") return digits.slice(0, -1);
  let next: string;
  if (key === "k") next = digits ? digits + K_ZEROS : digits;
  else if (key === "000" || key === "0") next = digits ? digits + key : digits;
  else next = digits + key;
  if (next === digits) return digits;
  const parsed = parseNairaInput(next);
  if (!parsed.ok && parsed.reason === "too-big") return digits;
  return next;
}
