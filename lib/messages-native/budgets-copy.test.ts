import { BLAME, JARGON } from "@/lib/messages/rules";

import { budgetsCopy } from "./budgets-copy";
import { debtsNativeCopy, debtWords } from "./debts-copy";

/** Every line of a copy object, with its functions called on sample values. */
function lines(copy: object): string[] {
  return Object.values(copy).flatMap((v): string[] => {
    if (typeof v === "string") return [v];
    if (Array.isArray(v)) return v as string[];
    if (typeof v === "function") {
      const f = v as (...a: unknown[]) => string;
      const samples: Record<number, unknown[][]> = {
        1: [["₦300"], [1], [3]],
        2: [["₦300", "Tunde"], [40, "₦20,000"], [15, "Jan"]],
        3: [["Tunde", "₦300", "₦750"]],
        4: [["Food", "₦300 left", "₦700 of ₦1,000", "Pacing well"]],
      };
      return (samples[f.length] ?? [[]]).map((args) => f(...args));
    }
    if (v && typeof v === "object") return lines(v);
    return [];
  });
}

describe.each(["EN", "PCM"] as const)("budgets and debts words (%s)", (lang) => {
  it("never show technical words or blame", () => {
    for (const s of [...lines(budgetsCopy(lang)), ...lines(debtsNativeCopy(lang)), ...lines(debtWords(lang))]) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("have every line in both languages", () => {
    expect(Object.keys(budgetsCopy(lang)).sort()).toEqual(Object.keys(budgetsCopy("EN")).sort());
    expect(Object.keys(debtsNativeCopy(lang)).sort()).toEqual(Object.keys(debtsNativeCopy("EN")).sort());
    expect(Object.keys(debtWords(lang)).sort()).toEqual(Object.keys(debtWords("EN")).sort());
  });
});

describe("debt words", () => {
  it("English is the web's own copy, unchanged", () => {
    expect(debtWords("EN").title).toBe("My Debts");
    expect(debtWords("EN").savePayment).toBe("Record payment");
  });

  it("Pidgin uses the owner's agreed name for My Debts and never says 'in debt'", () => {
    expect(debtWords("PCM").title).toBe("Wetin I dey owe");
    for (const lang of ["EN", "PCM"] as const) for (const s of [...lines(debtWords(lang)), ...lines(debtsNativeCopy(lang))]) expect(s).not.toMatch(/\bin debt\b|overdue/i);
  });

  it("writes a history line with or without where it was paid from", () => {
    expect(debtsNativeCopy("EN").historySub("5 Dec", null)).toBe("5 Dec");
    expect(debtsNativeCopy("EN").historySub("5 Dec", "OPay")).toBe("5 Dec · OPay");
  });

  it("says one person or many correctly", () => {
    expect(debtsNativeCopy("EN").stillToClear(2)).toBe("2 still to clear");
    expect(debtWords("PCM").peopleCount(1)).toBe("1 person");
    expect(debtWords("PCM").peopleCount(3)).toBe("3 people");
  });
});
