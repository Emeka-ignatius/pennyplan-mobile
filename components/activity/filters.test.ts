import { activityCopyEnglish as words } from "@/lib/messages-native/activity-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";

import {
  applyFilters,
  categoriesUsed,
  channelsUsed,
  filtersFromParams,
  groupByDay,
  isFiltering,
  matchesQuery,
  NO_FILTERS,
  periodStart,
  pickedCount,
  summarise,
  toggle,
} from "./filters";
import { dayLabel, entryTitle, timeLabel, whenLabel } from "./format";

// Friday 26 Dec 2026, 10:00 on this machine's clock.
const NOW = new Date(2026, 11, 26, 10, 0);
const at = (d: number, h = 9, m = 0) => new Date(2026, 11, d, h, m).toISOString();

let n = 0;
const entry = (over: Partial<LocalEntry>): LocalEntry => ({
  id: `e${++n}`,
  type: "EXPENSE",
  amountKobo: 30_000,
  categoryId: null,
  accountId: null,
  occurredAt: at(26),
  note: null,
  counterparty: null,
  source: "MANUAL",
  confidence: null,
  clientUpdatedAt: at(26),
  deleted: false,
  synced: true,
  ...over,
});

const names: Record<string, string> = { cat_food: "Food", cat_transport: "Transport", acc_opay: "OPay", acc_cash: "Cash" };
const nameOf = (id: string | null | undefined) => (id ? (names[id] ?? null) : null);

describe("periods", () => {
  it("start today at midnight, on Monday, and on the 1st", () => {
    expect(periodStart("TODAY", NOW)).toEqual(new Date(2026, 11, 26));
    expect(periodStart("WEEK", NOW)).toEqual(new Date(2026, 11, 21)); // Monday
    expect(periodStart("MONTH", NOW)).toEqual(new Date(2026, 11, 1));
    expect(periodStart("ALL", NOW)).toBeNull();
  });

  it("a Sunday belongs to the week that began the Monday before", () => {
    expect(periodStart("WEEK", new Date(2026, 11, 27, 8))).toEqual(new Date(2026, 11, 21));
  });
});

describe("search", () => {
  const rice = entry({ note: "Half bag rice", categoryId: "cat_food", amountKobo: 450_000, accountId: "acc_opay" });

  it("finds a word in the note, the category, the channel or the amount", () => {
    expect(matchesQuery(rice, "rice", "Food")).toBe(true);
    expect(matchesQuery(rice, "food", "Food")).toBe(true);
    expect(matchesQuery(rice, "opay", "Food", "OPay")).toBe(true);
    expect(matchesQuery(rice, "4500", "Food")).toBe(true);
    expect(matchesQuery(rice, "₦4,500", "Food")).toBe(true);
    expect(matchesQuery(rice, "n4500", "Food")).toBe(true);
  });

  it("needs every word typed, in any case", () => {
    expect(matchesQuery(rice, "RICE food", "Food")).toBe(true);
    expect(matchesQuery(rice, "rice bus", "Food")).toBe(false);
  });

  it("finds a person paid or paid by", () => {
    expect(matchesQuery(entry({ counterparty: "Chioma" }), "chioma", null)).toBe(true);
  });

  it("an empty search matches everything", () => {
    expect(matchesQuery(rice, "   ", null)).toBe(true);
  });
});

describe("applyFilters", () => {
  const list = [
    entry({ id: "today-food", categoryId: "cat_food", accountId: "acc_opay", occurredAt: at(26) }),
    entry({ id: "mon-bus", categoryId: "cat_transport", accountId: "acc_cash", occurredAt: at(22) }),
    entry({ id: "dec-in", type: "INCOME", amountKobo: 2_000_000, accountId: "acc_opay", occurredAt: at(3) }),
    entry({ id: "nov-food", categoryId: "cat_food", occurredAt: new Date(2026, 10, 30).toISOString() }),
    entry({ id: "gone", deleted: true }),
  ];
  const ids = (f: Partial<typeof NO_FILTERS>) => applyFilters(list, { ...NO_FILTERS, ...f }, nameOf, nameOf, NOW).map((e) => e.id);

  it("never shows a deleted entry", () => {
    expect(ids({})).toEqual(["today-food", "mon-bus", "dec-in", "nov-food"]);
  });

  it("keeps a period", () => {
    expect(ids({ period: "TODAY" })).toEqual(["today-food"]);
    expect(ids({ period: "WEEK" })).toEqual(["today-food", "mon-bus"]);
    expect(ids({ period: "MONTH" })).toEqual(["today-food", "mon-bus", "dec-in"]);
  });

  it("keeps spent or received", () => {
    expect(ids({ type: "INCOME" })).toEqual(["dec-in"]);
    expect(ids({ type: "EXPENSE" })).toEqual(["today-food", "mon-bus", "nov-food"]);
  });

  it("takes several categories at once", () => {
    expect(ids({ categoryIds: ["cat_food"] })).toEqual(["today-food", "nov-food"]);
    expect(ids({ categoryIds: ["cat_food", "cat_transport"] })).toEqual(["today-food", "mon-bus", "nov-food"]);
  });

  it("keeps a channel, and several", () => {
    expect(ids({ accountIds: ["acc_opay"] })).toEqual(["today-food", "dec-in"]);
    expect(ids({ accountIds: ["acc_opay", "acc_cash"] })).toEqual(["today-food", "mon-bus", "dec-in"]);
  });

  it("puts filters together", () => {
    expect(ids({ period: "MONTH", accountIds: ["acc_opay"], type: "EXPENSE" })).toEqual(["today-food"]);
    expect(ids({ query: "transport", period: "WEEK" })).toEqual(["mon-bus"]);
  });
});

describe("totals and groups", () => {
  const list = [
    entry({ amountKobo: 450_000, occurredAt: at(26, 9, 40) }),
    entry({ amountKobo: 30_000, occurredAt: at(26, 7, 55) }),
    entry({ type: "INCOME", amountKobo: 2_000_000, occurredAt: at(25, 18, 20) }),
    entry({ amountKobo: 60_000, occurredAt: at(25, 16, 5) }),
  ];

  it("adds spent and received apart", () => {
    expect(summarise(list)).toEqual({ spentKobo: 540_000, receivedKobo: 2_000_000, count: 4 });
  });

  it("groups by local day, newest day first, each with its own totals", () => {
    const groups = groupByDay(list);
    expect(groups.map((g) => [g.key, g.count, g.spentKobo, g.receivedKobo])).toEqual([
      ["2026-12-26", 2, 480_000, 0],
      ["2026-12-25", 2, 60_000, 2_000_000],
    ]);
  });

  it("offers the categories and channels used most, most first", () => {
    const used = [entry({ categoryId: "a", accountId: "x" }), entry({ categoryId: "b", accountId: "x" }), entry({ categoryId: "b" }), entry({ categoryId: "b", deleted: true })];
    expect(categoriesUsed(used)).toEqual(["b", "a"]);
    expect(channelsUsed(used)).toEqual(["x"]);
  });
});

describe("picking", () => {
  it("toggles an id in and out", () => {
    expect(toggle(["a"], "b")).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a")).toEqual(["b"]);
  });

  it("counts what is picked, apart from the search words", () => {
    expect(pickedCount({ ...NO_FILTERS, period: "WEEK", categoryIds: ["a", "b"] })).toBe(3);
    expect(isFiltering({ ...NO_FILTERS, query: "rice" })).toBe(true);
    expect(isFiltering(NO_FILTERS)).toBe(false);
  });

  it("reads filters from a link, and ignores anything it doesn't know", () => {
    expect(filtersFromParams({ period: "WEEK", type: "EXPENSE", category: "cat_food" })).toEqual({ ...NO_FILTERS, period: "WEEK", type: "EXPENSE", categoryIds: ["cat_food"] });
    expect(filtersFromParams({ period: "YEAR", type: "x", category: "<script>" })).toEqual(NO_FILTERS);
    expect(filtersFromParams({ period: ["MONTH", "WEEK"] }).period).toBe("MONTH");
  });
});

describe("words for when and what", () => {
  it("says the time in 24 hours", () => {
    expect(timeLabel(at(26, 7, 5))).toBe("7:05");
    expect(timeLabel(at(26, 18, 20))).toBe("18:20");
  });

  it("names today, yesterday, then the day and date, with a year only for another year", () => {
    expect(dayLabel(new Date(2026, 11, 26), words, "Today", NOW)).toBe("Today");
    expect(dayLabel(new Date(2026, 11, 25), words, "Today", NOW)).toBe("Yesterday");
    expect(dayLabel(new Date(2026, 11, 24), words, "Today", NOW)).toBe("Thursday, 24 Dec");
    expect(dayLabel(new Date(2025, 11, 24), words, "Today", NOW)).toBe("Wednesday, 24 Dec 2025");
  });

  it("says when an entry was, with the date", () => {
    expect(whenLabel(at(26, 9, 40), words, "Today", NOW)).toBe("Today, 26 Dec · 9:40");
    expect(whenLabel(at(23, 19, 45), words, "Today", NOW)).toBe("Wednesday, 23 Dec · 19:45");
  });

  it("names an entry by your words first, then its category, then Spent or Money in", () => {
    expect(entryTitle({ note: "Rice", counterparty: null, type: "EXPENSE" }, "Food", words)).toBe("Rice");
    expect(entryTitle({ note: null, counterparty: "Chioma", type: "INCOME" }, null, words)).toBe("Chioma");
    expect(entryTitle({ note: null, counterparty: null, type: "EXPENSE" }, "Food", words)).toBe("Food");
    expect(entryTitle({ note: null, counterparty: null, type: "INCOME" }, null, words)).toBe("Money in");
  });
});
