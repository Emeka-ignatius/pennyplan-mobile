import { insightsCopyEnglish as words } from "@/lib/messages-native/insights-copy";

import { addDays, barHeight, breakdown, monthBars, weekBars } from "./insights-math";

describe("breakdown", () => {
  it("adds an 'everything else' piece so the pieces add up to all the spending", () => {
    const parts = breakdown(
      [
        { categoryId: "cat_food", name: "Food", spentKobo: 690_000, percentOfSpending: 41 },
        { categoryId: "cat_transport", name: "Transport", spentKobo: 420_000, percentOfSpending: 25 },
      ],
      1_680_000,
    );
    expect(parts.map((p) => [p.name, p.isRest, p.spentKobo])).toEqual([
      ["Food", false, 690_000],
      ["Transport", false, 420_000],
      ["", true, 570_000],
    ]);
    expect(Math.round(parts.reduce((s, p) => s + p.percent, 0))).toBe(100);
  });

  it("is empty when nothing was spent, and leaves out categories with nothing in them", () => {
    expect(breakdown([], 0)).toEqual([]);
    expect(breakdown([{ categoryId: "a", name: "A", spentKobo: 0, percentOfSpending: 0 }, { categoryId: "b", name: "B", spentKobo: 100, percentOfSpending: 100 }], 100).map((p) => p.name)).toEqual(["B"]);
  });
});

describe("week bars", () => {
  const days = [
    { date: "2026-12-21", expenseKobo: 250_000 },
    { date: "2026-12-22", expenseKobo: 270_000 },
    { date: "2026-12-25", expenseKobo: 630_000 },
  ];

  it("are Monday to Sunday, today orange, days not reached yet empty", () => {
    const bars = weekBars(days, "2026-12-21", "2026-12-25", words.weekdaysShort);
    expect(bars.map((b) => b.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(bars.map((b) => b.expenseKobo)).toEqual([250_000, 270_000, 0, 0, 630_000, 0, 0]);
    expect(bars.filter((b) => b.current).map((b) => b.label)).toEqual(["Fri"]);
    expect(bars.filter((b) => b.future).map((b) => b.label)).toEqual(["Sat", "Sun"]);
  });

  it("cross a month end by the calendar", () => {
    expect(weekBars([], "2026-12-28", "2027-01-01", words.weekdaysShort).map((b) => b.key)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
  });
});

describe("month bars", () => {
  it("are weeks of the month, the last one running to the month's end", () => {
    const bars = monthBars(
      [
        { date: "2026-12-01", expenseKobo: 100 },
        { date: "2026-12-07", expenseKobo: 200 },
        { date: "2026-12-08", expenseKobo: 400 },
        { date: "2026-12-31", expenseKobo: 800 },
      ],
      "2026-12-01",
      "2026-12-26",
      words.weekSpan,
    );
    expect(bars.map((b) => [b.label, b.expenseKobo])).toEqual([
      ["1–7", 300],
      ["8–14", 400],
      ["15–21", 0],
      ["22–28", 0],
      ["29–31", 800],
    ]);
    expect(bars.filter((b) => b.current).map((b) => b.label)).toEqual(["22–28"]);
    expect(bars.filter((b) => b.future).map((b) => b.label)).toEqual(["29–31"]);
  });

  it("a February of 28 days has four bars", () => {
    expect(monthBars([], "2027-02-01", "2027-02-10", words.weekSpan)).toHaveLength(4);
  });
});

describe("bar height", () => {
  it("scales to the biggest, with a visible stub for nothing", () => {
    expect(barHeight(630_000, 630_000)).toBe(60);
    expect(barHeight(1, 630_000)).toBe(6);
    expect(barHeight(0, 630_000)).toBe(4);
  });
});
