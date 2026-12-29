import { BUSINESS_SELLS, SALE_SUGGESTIONS, SELLS_NAME } from "@/lib/business/business-sells";
import { BLAME, JARGON } from "@/lib/messages/rules";

import { businessOnboardingCopy, suggestionName } from "./business-onboarding-copy";

const shown = (copy: object): string[] =>
  Object.entries(copy).flatMap(([key, v]) =>
    key === "settingUpExample" || key === "tourBody"
      ? [] // what a person might type ("sold 5 packs 12500") is their words, not ours
      : typeof v === "function"
        ? [String((v as (...a: unknown[]) => unknown)("De-Foodies", "Ada")), String((v as (...a: unknown[]) => unknown)("De-Foodies", null))]
        : typeof v === "string"
          ? [v]
          : Object.values(v as object).map(String),
  );

describe.each(["EN", "PCM"] as const)("the business setup words (%s)", (lang) => {
  it("never shows technical words or blames, and none is empty", () => {
    for (const s of shown(businessOnboardingCopy(lang))) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
      expect(s.trim()).not.toBe("");
    }
  });
  it("has every line English has, and a name for each of the seven", () => {
    expect(Object.keys(businessOnboardingCopy(lang)).sort()).toEqual(Object.keys(businessOnboardingCopy("EN")).sort());
    expect(Object.keys(businessOnboardingCopy(lang).sellsNames).sort()).toEqual([...BUSINESS_SELLS].sort());
  });
  it("never says PennyPlan holds the money", () => {
    for (const s of shown(businessOnboardingCopy(lang))) expect(s).not.toMatch(/\b(we hold|your balance|deposit|withdraw)\b/i);
  });
});

it("English uses the shared names and the artboards' words; Yoruba, Igbo and Hausa read English", () => {
  const en = businessOnboardingCopy("EN");
  expect(en.sellsNames).toEqual(SELLS_NAME);
  expect([en.placesTitle, en.bothTitle, en.settingUpReady, en.saleSkip, en.moneySkip]).toEqual(["Where do your sales and costs go?", "Money in, and where it lives", "You're set. Log your first sale", "Skip for now", "Skip, add it later"]);
  expect(en.settingUpTitle("De-Foodies", "Ada Obi")).toBe("Getting De-Foodies ready, Ada");
  for (const lang of ["YO", "IG", "HA"] as const) expect(businessOnboardingCopy(lang)).toBe(en);
});

it("suggestion names go through the copy system (English as given until translated)", () => {
  for (const item of SALE_SUGGESTIONS.FOOD) expect(suggestionName("PCM", item)).toBe(item);
  expect(suggestionName("EN", "Jollof rice")).toBe("Jollof rice");
});
