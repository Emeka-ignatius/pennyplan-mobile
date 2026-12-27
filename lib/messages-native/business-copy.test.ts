import { BLAME, JARGON } from "@/lib/messages/rules";

import { businessNativeCopy, businessWords, pidginBusinessKeys, statementWords } from "./business-copy";

/** Every line as shown, with sample values for the ones that take some. */
const shown = (copy: object): string[] =>
  Object.values(copy).flatMap((v) => (typeof v === "function" ? [String((v as (...a: unknown[]) => unknown)("₦12,000", "a***@mail.com"))] : typeof v === "string" ? [v] : []));

describe.each(["EN", "PCM"] as const)("Business words on the phone (%s)", (lang) => {
  it("never shows technical words or blames", () => {
    for (const s of [...shown(businessNativeCopy(lang)), ...shown(businessWords(lang)), ...shown(statementWords(lang))]) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("has every line in both languages, none empty", () => {
    expect(Object.keys(businessNativeCopy(lang)).sort()).toEqual(Object.keys(businessNativeCopy("EN")).sort());
    expect(Object.keys(businessWords(lang)).sort()).toEqual(Object.keys(businessWords("EN")).sort());
    for (const s of shown(businessNativeCopy(lang))) expect(s.trim()).not.toBe("");
  });

  it("never says it deletes the account on the 'use that account' path (nothing is removed)", () => {
    expect(businessNativeCopy(lang).otherBody).not.toMatch(/remove|delete am/i);
  });
});

it("the Pidgin overrides only name lines that exist in English", () => {
  const english = Object.keys(businessWords("EN"));
  for (const k of pidginBusinessKeys) expect(english).toContain(k);
});
