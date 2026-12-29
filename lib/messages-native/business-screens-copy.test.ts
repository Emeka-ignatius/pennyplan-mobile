import { BLAME, JARGON } from "@/lib/messages/rules";

import { businessScreenCopy } from "./business-screens-copy";

const shown = (copy: object): string[] =>
  Object.values(copy).flatMap((v) =>
    typeof v === "function" ? [String((v as (...a: unknown[]) => unknown)("₦12,000", "De-Foodies"))] : typeof v === "string" ? [v] : Array.isArray(v) ? v.map(String) : Object.values(v as object).map(String),
  );

describe.each(["EN", "PCM"] as const)("the business screens' words (%s)", (lang) => {
  it("never shows technical words or blames, and none is empty", () => {
    for (const s of shown(businessScreenCopy(lang))) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
      expect(s.trim()).not.toBe("");
    }
  });
  it("has every line English has", () => expect(Object.keys(businessScreenCopy(lang)).sort()).toEqual(Object.keys(businessScreenCopy("EN")).sort()));
  it("never says PennyPlan holds the money", () => {
    for (const s of shown(businessScreenCopy(lang))) expect(s).not.toMatch(/\b(we hold|your balance|wallet)\b/i);
  });
});

it("uses the artboards' words", () => {
  const s = businessScreenCopy("EN");
  expect([s.tabPutIn, s.tabTookOut, s.saveSale, s.saveCost, s.savePutIn, s.saveTookOut, s.onlyYou]).toEqual(["Put in", "Took out", "Save sale", "Save cost", "Save money put in", "Save money taken out", "Only you can see your entries."]);
  expect(s.saved("Sale", "₦12,500")).toBe("Sale ₦12,500 saved");
  expect(s.paceWhen("mid", "March")).toBe("mid-March");
});
