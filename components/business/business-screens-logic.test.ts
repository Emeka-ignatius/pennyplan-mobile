import type { LocalEntry } from "@/lib/offline-sync/db";

import { applyWords, blankBusinessForm, paceTip, profitByDay, recentItems, reportChoiceRange, shortDay, shortSpan, soldMost, wordsAmount } from "./business-logic";

// The helpers the designer's screens added (B1-BusinessHome's tip, B1-AddSale's words box and items, B1-BusinessActivity's day
// profit, B2-Report's choices, spans and "What sold most").
let n = 0;
const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).toISOString();
const entry = (over: Partial<LocalEntry>): LocalEntry => ({
  id: `e${++n}`,
  type: "INCOME",
  amountKobo: 100_000,
  categoryId: null,
  accountId: null,
  occurredAt: at(16),
  note: null,
  counterparty: null,
  source: "MANUAL",
  confidence: null,
  businessKind: "SALE",
  businessCategory: null,
  clientUpdatedAt: at(16),
  deleted: false,
  synced: true,
  ...over,
});
const NOW = new Date(2026, 11, 26, 15);

describe("Penny's tip on the money put in", () => {
  it("says when the rest is back at the pace so far, as early / mid / late in a month", () => {
    // started 1 Dec, 26 days, ₦65,200 earned back of ₦250,000: about 74 more days -> 10 March, "early March"
    const tip = paceTip({ capitalInKobo: 25_000_000, earnedBackKobo: 6_520_000 }, "2026-12-01", NOW);
    expect(tip).toEqual({ kind: "by", part: "early", month: 2, year: 2027 });
  });
  it("says nothing it can't say honestly", () => {
    expect(paceTip({ capitalInKobo: 0, earnedBackKobo: 0 }, "2026-12-01", NOW)).toBeNull();
    expect(paceTip({ capitalInKobo: 100, earnedBackKobo: 0 }, "2026-12-01", NOW)).toBeNull();
    expect(paceTip({ capitalInKobo: 100, earnedBackKobo: null }, "2026-12-01", NOW)).toBeNull();
    expect(paceTip({ capitalInKobo: 100_000, earnedBackKobo: 10 }, "2026-12-24", NOW)).toBeNull(); // under a week
    expect(paceTip({ capitalInKobo: 100_000_000, earnedBackKobo: 100 }, "2026-12-01", NOW)).toBeNull(); // years away
  });
  it("all back", () => expect(paceTip({ capitalInKobo: 100, earnedBackKobo: 150 }, "2026-12-01", NOW)).toEqual({ kind: "all-back" }));
});

describe("the words box", () => {
  it("takes the biggest number as the money (the small ones are counts)", () => {
    expect(wordsAmount("sold 5 jollof packs 12500")).toBe("12500");
    expect(wordsAmount("took 15k for rent")).toBe("15k");
    expect(wordsAmount("rice and oil")).toBeNull();
  });
  it("fills amount and note, and undoes what a deleted word filled", () => {
    const base = blankBusinessForm("SALE");
    const one = applyWords(base, "sold 5 jollof packs 12500");
    expect(one.form).toMatchObject({ kind: "SALE", amountText: "12500", note: "5 jollof packs" });
    expect(one.filledAmount).toBe(true);
    expect(applyWords(base, "").form).toEqual(base);
  });
  it("a cost named on the Sale tab moves to Cost with its tile; Took out stays on its tab", () => {
    expect(applyWords(blankBusinessForm("SALE"), "rice and oil 20000").form).toMatchObject({ kind: "COST", category: "STOCK", note: "rice and oil" });
    expect(applyWords(blankBusinessForm("OWNER_DRAW"), "took 15k for rent").form).toMatchObject({ kind: "OWNER_DRAW", category: null, amountText: "15k" });
    expect(applyWords(blankBusinessForm("SALE"), "put in 50k").form).toMatchObject({ kind: "CAPITAL_IN", amountText: "50k" });
  });
  it("keeps an item the person picked", () => {
    expect(applyWords({ ...blankBusinessForm("SALE"), note: "Jollof rice" }, "sold 8 packs 20000").form.note).toBe("Jollof rice");
  });
});

it("recent items: what sales were called, newest first, each once", () => {
  const list = [entry({ note: "Jollof rice" }), entry({ note: "jollof rice " }), entry({ note: "Small chops" }), entry({ note: "x", businessKind: "COST", type: "EXPENSE" }), entry({ note: "" })];
  expect(recentItems(list)).toEqual(["Jollof rice", "Small chops"]);
});

it("what sold most: sales in the days by name, with the share of all sales", () => {
  const list = [entry({ note: "Jollof", amountKobo: 300 }), entry({ note: "jollof", amountKobo: 300 }), entry({ note: "Chops", amountKobo: 200 }), entry({ note: null, amountKobo: 200 }), entry({ note: "Old", occurredAt: at(1) })];
  expect(soldMost(list, { first: "2026-12-10", last: "2026-12-26" })).toEqual([
    { name: "Jollof", salesKobo: 600, percent: 60 },
    { name: "Chops", salesKobo: 200, percent: 20 },
  ]);
});

it("each day's profit counts every sale and cost of the day, not money put in or taken out", () => {
  const list = [entry({ amountKobo: 1000 }), entry({ amountKobo: 300, businessKind: "COST", businessCategory: "STOCK", type: "EXPENSE" }), entry({ amountKobo: 5000, businessKind: "CAPITAL_IN" }), entry({ amountKobo: 900, occurredAt: at(15), businessKind: "COST", businessCategory: "RENT", type: "EXPENSE" })];
  const days = profitByDay(list);
  expect(days.get("2026-12-16")).toBe(700);
  expect(days.get("2026-12-15")).toBe(-900);
});

describe("the report's days", () => {
  it("This week · This month · Last month ask for the API's periods; All time runs from the start day", () => {
    expect(reportChoiceRange("month", "2026-11-06", NOW)).toEqual({ range: { first: "2026-12-01", last: "2026-12-26" }, body: { period: "THIS_MONTH" } });
    expect(reportChoiceRange("last", "2026-11-06", NOW).range).toEqual({ first: "2026-11-01", last: "2026-11-30" });
    expect(reportChoiceRange("week", "2026-11-06", NOW).range).toEqual({ first: "2026-12-21", last: "2026-12-26" });
    expect(reportChoiceRange("all", "2026-11-06", NOW)).toEqual({ range: { first: "2026-11-06", last: "2026-12-26" }, body: { period: "CUSTOM", from: "2026-11-06", to: "2026-12-26" } });
    expect(reportChoiceRange("all", "2024-01-01", NOW).body).toBeNull(); // longer than a statement can be
  });
  it("are written short", () => {
    expect(shortSpan({ first: "2026-12-22", last: "2026-12-26" }, NOW)).toBe("22–26 Dec");
    expect(shortSpan({ first: "2026-12-01", last: "2026-12-26" }, NOW)).toBe("1–26 Dec 2026");
    expect(shortSpan({ first: "2026-11-06", last: "2026-12-26" }, NOW)).toBe("6 Nov – 26 Dec 2026");
    expect(shortDay("2026-12-24")).toBe("Thu 24 Dec");
  });
});
