import { homeCopyEnglish as copy } from "@/lib/messages/copy";
import type { Budget } from "@/lib/queries/budgets";

import { barTone, daysInPeriod, defaultPeriod, existing, fillPercent, groupBudgets, hasBothPeriods, perDayKobo, plannedInCategories, statusLine, wholeNaira } from "./budget-logic";

const budget = (over: Partial<Budget> = {}): Budget => ({
  id: "b1",
  categoryId: null,
  categoryName: null,
  period: "WEEK",
  amountKobo: 2_600_000,
  spentKobo: 1_640_000,
  remainingKobo: 960_000,
  percentUsed: 63,
  status: "on_track",
  periodStart: "2026-12-21T00:00:00.000Z",
  periodEnd: "2026-12-28T00:00:00.000Z",
  daysLeft: 3,
  ...over,
});

describe("budget logic", () => {
  it("groups the limit on all spending apart from the category ones, the most used category first", () => {
    const list = [
      budget({ id: "all" }),
      budget({ id: "food", categoryId: "cat_food", categoryName: "Food", percentUsed: 72 }),
      budget({ id: "air", categoryId: "cat_airtime_data", categoryName: "Airtime & data", percentUsed: 127, status: "over" }),
      budget({ id: "month", categoryId: "cat_food", period: "MONTH", percentUsed: 99 }),
    ];
    const g = groupBudgets(list, "WEEK");
    expect(g.overall?.id).toBe("all");
    expect(g.categories.map((b) => b.id)).toEqual(["air", "food"]);
    expect(groupBudgets(list, "MONTH")).toEqual({ overall: null, categories: [list[3]] });
  });

  it("opens on the week unless there are only monthly limits, and shows the switch only with both", () => {
    expect(defaultPeriod([])).toBe("WEEK");
    expect(defaultPeriod([budget({ period: "MONTH" })])).toBe("MONTH");
    expect(defaultPeriod([budget({ period: "MONTH" }), budget()])).toBe("WEEK");
    expect(hasBothPeriods([budget()])).toBe(false);
    expect(hasBothPeriods([budget(), budget({ period: "MONTH" })])).toBe(true);
  });

  it("keeps the bar inside 0..100 whatever the API sends, and turns amber from nearly used up", () => {
    expect(fillPercent({ percentUsed: 127 })).toBe(100);
    expect(fillPercent({ percentUsed: -5 })).toBe(0);
    expect(fillPercent({ percentUsed: 62.6 })).toBe(63);
    expect(barTone("on_track")).toBe("brand");
    expect(barTone("near")).toBe("warning");
    expect(barTone("over")).toBe("warning");
  });

  it("works out safe to spend today from what is left and the days to go, down to whole naira", () => {
    expect(perDayKobo({ remainingKobo: 960_000, daysLeft: 3 })).toBe(320_000);
    expect(perDayKobo({ remainingKobo: 100_001, daysLeft: 3 })).toBe(33_300);
    expect(wholeNaira(371_428.57)).toBe(371_400);
    expect(perDayKobo({ remainingKobo: 0, daysLeft: 3 })).toBeNull();
    expect(perDayKobo({ remainingKobo: -80_000, daysLeft: 3 })).toBeNull();
    expect(perDayKobo({ remainingKobo: 5_000, daysLeft: 0 })).toBeNull();
  });

  it("says one kind status line: pacing well, nearly used up, or over by the real amount", () => {
    expect(statusLine({ status: "on_track", remainingKobo: 280_000 }, copy)).toBe("Pacing well");
    expect(statusLine({ status: "near", remainingKobo: 30_000 }, copy)).toBe("Nearly used up");
    expect(statusLine({ status: "over", remainingKobo: -80_000 }, copy)).toBe("Over by ₦800");
  });

  it("adds up the category limits, leaving out the one being changed and adding what is typed", () => {
    const list = [budget({ id: "all" }), budget({ id: "food", categoryId: "cat_food", amountKobo: 1_000_000 }), budget({ id: "bus", categoryId: "cat_transport", amountKobo: 500_000 }), budget({ id: "m", categoryId: "cat_food", period: "MONTH", amountKobo: 9 })];
    expect(plannedInCategories(list, "WEEK")).toBe(1_500_000);
    expect(plannedInCategories(list, "WEEK", { excludeId: "food", adding: 200_000 })).toBe(700_000);
  });

  it("finds a budget already set for the same choice and period", () => {
    const list = [budget({ id: "all" }), budget({ id: "food", categoryId: "cat_food" })];
    expect(existing(list, null, "WEEK")?.id).toBe("all");
    expect(existing(list, "cat_food", "WEEK")?.id).toBe("food");
    expect(existing(list, "cat_food", "MONTH")).toBeUndefined();
  });

  it("counts 7 days in a week and the real days in this month", () => {
    expect(daysInPeriod("WEEK")).toBe(7);
    expect(daysInPeriod("MONTH", new Date(2026, 1, 10))).toBe(28);
    expect(daysInPeriod("MONTH", new Date(2026, 11, 26))).toBe(31);
  });
});
