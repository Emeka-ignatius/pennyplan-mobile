import { BLAME, JARGON } from "@/lib/messages/rules";

import { settingsNativeCopy } from "./settings-copy";

const lines = (lang: "EN" | "PCM") => Object.values(settingsNativeCopy(lang)).flatMap((v) => (typeof v === "function" ? [(v as (a: string) => string)("1.0.0")] : [v as string]));

describe.each(["EN", "PCM"] as const)("mobile-only Settings words (%s)", (lang) => {
  it("never shows technical words or blames", () => {
    for (const s of lines(lang)) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("has every line in both languages, none empty", () => {
    expect(Object.keys(settingsNativeCopy(lang)).sort()).toEqual(Object.keys(settingsNativeCopy("EN")).sort());
    for (const s of lines(lang)) expect(s.trim()).not.toBe("");
  });

  it("never says PennyPlan holds money (the non-custodial rule)", () => {
    expect(settingsNativeCopy(lang).deleteMoneySafe).toMatch(/PennyPlan (never holds|no dey hold)/);
  });
});
