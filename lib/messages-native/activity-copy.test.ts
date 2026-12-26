import { BLAME, JARGON } from "@/lib/messages/rules";

import { activityCopy } from "./activity-copy";
import { insightsCopy } from "./insights-copy";

/** Every line of a copy object, with its functions called on sample values. */
function lines(copy: object): string[] {
  return Object.values(copy).flatMap((v): string[] => {
    if (typeof v === "string") return [v];
    if (Array.isArray(v)) return v as string[];
    if (typeof v === "function") {
      const f = v as (...a: unknown[]) => string;
      const samples: Record<number, unknown[][]> = {
        1: [["₦300"], [1], [3]],
        2: [["₦300", "Food"], [1, "transport"], [3, "rice"]],
        3: [["This week", "₦300", "₦250"], ["Food", "₦300", null]],
        4: [["Wednesday", 24, "Dec", null], ["Wednesday", 24, "Dec", 2025]],
      };
      return (samples[f.length] ?? [[]]).map((args) => f(...args));
    }
    if (v && typeof v === "object") return lines(v);
    return [];
  });
}

describe.each(["EN", "PCM"] as const)("activity and insights words (%s)", (lang) => {
  it("never show technical words or blame", () => {
    for (const s of [...lines(activityCopy(lang)), ...lines(insightsCopy(lang))]) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("have every line in both languages", () => {
    expect(Object.keys(activityCopy(lang)).sort()).toEqual(Object.keys(activityCopy("EN")).sort());
    expect(Object.keys(insightsCopy(lang)).sort()).toEqual(Object.keys(insightsCopy("EN")).sort());
  });
});

describe("activity words", () => {
  const copy = activityCopy("EN");
  it("counts entries in plain words", () => {
    expect(copy.showEntries(1)).toBe("Show 1 entry");
    expect(copy.showEntries(4)).toBe("Show 4 entries");
    expect(copy.searchMatches(5, "transport")).toBe("5 entries match “transport”");
  });

  it("leaves money in out when there was none", () => {
    expect(copy.filteredTotals("This week", "₦16,800", "₦20,000")).toBe("This week · ₦16,800 spent · +₦20,000 in");
    expect(copy.filteredTotals("Food", "₦4,200", null)).toBe("Food · ₦4,200 spent");
  });
});
