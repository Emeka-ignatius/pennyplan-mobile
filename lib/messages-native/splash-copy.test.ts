import { BLAME, JARGON } from "@/lib/messages/rules";

import { splashCopy } from "./splash-copy";

const lines = (lang: "EN" | "PCM") => {
  const c = splashCopy(lang);
  // Amounts are examples ("rice ₦4,500"): their figures are not status codes, so they are left out of the word check.
  return [...c.chips.map((chip) => (chip.kind === "amount" ? chip.label.replace(/[\d,₦+]/g, "") : chip.label)), c.skipHint];
};

describe.each(["EN", "PCM"] as const)("splash words (%s)", (lang) => {
  it("never show technical words or blame, none empty", () => {
    for (const s of lines(lang)) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
    for (const chip of splashCopy(lang).chips) expect(chip.label.trim()).not.toBe("");
    expect(splashCopy(lang).skipHint.trim()).not.toBe("");
  });

  it("has six chips: three money channels and three logged amounts", () => {
    const { chips } = splashCopy(lang);
    expect(chips).toHaveLength(6);
    expect(chips.filter((c) => c.kind === "channel")).toHaveLength(3);
    expect(chips.filter((c) => c.kind === "amount")).toHaveLength(3);
  });
});
