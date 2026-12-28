import { BLAME, JARGON } from "@/lib/messages/rules";

import { phoneCopy } from "./phone-copy";

const lines = (lang: "EN" | "PCM") => Object.values(phoneCopy(lang)).flatMap((v) => (typeof v === "function" ? [(v as (a: string) => string)("₦30,000")] : [v as string]));

describe.each(["EN", "PCM"] as const)("words for entries that need a look (%s)", (lang) => {
  it("never shows technical words or blames", () => {
    for (const s of lines(lang)) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("has every line in both languages, none empty", () => {
    expect(Object.keys(phoneCopy(lang)).sort()).toEqual(Object.keys(phoneCopy("EN")).sort());
    for (const s of lines(lang)) expect(s.trim()).not.toBe("");
  });
});
