import { saleSuggestions } from "@/lib/business/business-sells";

import { ITEM_CHIPS_MAX, saleItemChips } from "./business-logic";

describe("the 'What was sold' chips (owner, 29 Dec 2026)", () => {
  it("own recent items first, then the suggestions for what the business sells, never twice (case and spaces ignored)", () => {
    expect(saleItemChips({ recent: ["jollof  rice", "Egusi soup"], suggestions: saleSuggestions("FOOD") })).toEqual([
      "jollof rice",
      "Egusi soup",
      "Fried rice",
      "Small chops",
      "Shawarma",
      "Meat pie",
      "Puff-puff",
      "Drinks",
      "Takeaway packs",
    ]);
  });
  it("what is on the card leads only when it is a new name; picking a chip never moves it", () => {
    expect(saleItemChips({ current: "Akara", recent: ["Egusi soup"], suggestions: ["Drinks"] })).toEqual(["Akara", "Egusi soup", "Drinks"]);
    expect(saleItemChips({ current: "drinks", recent: ["Egusi soup"], suggestions: ["Drinks"] })).toEqual(["Egusi soup", "Drinks"]);
  });
  it("no answer yet, or Other: only the person's own items", () => {
    expect(saleItemChips({ recent: ["Egusi soup"], suggestions: saleSuggestions(null) })).toEqual(["Egusi soup"]);
    expect(saleItemChips({ recent: [], suggestions: saleSuggestions("OTHER") })).toEqual([]);
  });
  it("never more than the cap, own items kept before suggestions", () => {
    const recent = Array.from({ length: 10 }, (_, i) => `item ${i}`);
    const chips = saleItemChips({ recent, suggestions: saleSuggestions("FASHION") });
    expect(chips).toHaveLength(ITEM_CHIPS_MAX);
    expect(chips.slice(0, 10)).toEqual(recent);
  });
});
