import { BLAME, JARGON } from "@/lib/messages/rules";

import { uiCopy } from "./ui-copy";

const lines = (lang: "EN" | "PCM") =>
  Object.values(uiCopy(lang)).flatMap((v) => (typeof v === "function" ? [(v as (a: string, b: string) => string)("₦300", "Food")] : [v as string]));

describe.each(["EN", "PCM"] as const)("mobile-only words (%s)", (lang) => {
  it("never shows technical words or blames", () => {
    for (const s of lines(lang)) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("has every line in both languages", () => {
    expect(Object.keys(uiCopy(lang)).sort()).toEqual(Object.keys(uiCopy("EN")).sort());
  });
});
