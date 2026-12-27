import { BLAME, JARGON } from "@/lib/messages/rules";

import { pushCopy } from "./push-copy";

const lines = (lang: "EN" | "PCM") => Object.values(pushCopy(lang)) as string[];

describe.each(["EN", "PCM"] as const)("push words built on the phone (%s)", (lang) => {
  it("never carries an amount, a percentage, a figure or a name (they can show on a locked screen)", () => {
    for (const s of lines(lang)) {
      expect(s).not.toMatch(/₦|naira|%|\d/i);
      expect(s).not.toMatch(/Ada|Okafor|\{|\$/);
    }
  });

  it("never shows technical words or blames", () => {
    for (const s of lines(lang)) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("has every line in both languages, none empty", () => {
    expect(Object.keys(pushCopy(lang)).sort()).toEqual(Object.keys(pushCopy("EN")).sort());
    for (const s of lines(lang)) expect(s.trim()).not.toBe("");
  });
});
