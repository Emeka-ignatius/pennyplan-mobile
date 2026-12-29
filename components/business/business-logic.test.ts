import { businessCopy } from "@/lib/messages/business-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";

import {
  announcementKey,
  appSide,
  blankBusinessForm,
  canQueueBusinessEntry,
  capitalEntry,
  checkBusinessDetails,
  checkBusinessEdit,
  checkBusinessForm,
  currentUse,
  dayBoxText,
  daysIn,
  fillFromWords,
  filterBusiness,
  finishBusinessSetup,
  formFromEntry,
  homeFigures,
  isBusinessFormFilled,
  keepOf100,
  kindTitle,
  NO_BUSINESS_FILTERS,
  planUseForChange,
  rangeWords,
  readDay,
  reportFigures,
  reportRange,
  resolveMyBusiness,
  salesAndCosts,
  showBusinessAnnouncement,
  singleAmount,
  statementProblem,
  statementRequest,
  withBusinessKind,
} from "./business-logic";

// Wednesday 16 December 2026, mid-morning on the phone's clock.
const NOW = new Date(2026, 11, 16, 10, 0, 0);
const at = (day: number, hour = 9, month = 11) => new Date(2026, month, day, hour, 0, 0).toISOString();
let n = 0;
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
const sale = (kobo: number, day = 16) => entry({ amountKobo: kobo, occurredAt: at(day), businessKind: "SALE", type: "INCOME" });
const cost = (kobo: number, day = 16, category: LocalEntry["businessCategory"] = "STOCK") => entry({ amountKobo: kobo, occurredAt: at(day), businessKind: "COST", businessCategory: category, type: "EXPENSE" });
const capital = (kobo: number, day = 1) => entry({ amountKobo: kobo, occurredAt: at(day), businessKind: "CAPITAL_IN", type: "INCOME" });

describe("which business the screens show (resolveMyBusiness)", () => {
  const known = { name: "Ike's Kitchen", startedOn: "2026-11-01", openingCashKobo: null, paused: false, sells: null };
  it("waits while nothing is known", () => expect(resolveMyBusiness({ answer: undefined, failed: false, saved: { business: known } })).toEqual({ status: "loading" }));
  it("the server's answer wins over the phone's memory", () => {
    expect(resolveMyBusiness({ answer: { business: null }, failed: false, saved: { business: known } })).toEqual({ status: "off" });
    expect(resolveMyBusiness({ answer: { business: { ...known, paused: true } }, failed: false, saved: undefined }).status).toBe("paused");
  });
  it("uses the phone's memory only when the server could not be asked", () => {
    expect(resolveMyBusiness({ answer: undefined, failed: true, saved: { business: known } })).toEqual({ status: "on", business: known });
    expect(resolveMyBusiness({ answer: undefined, failed: true, saved: null })).toEqual({ status: "off" });
  });
});

describe("which layout (appSide)", () => {
  it("a person with no business keeps the personal layout, whatever they answered", () => {
    for (const useFor of [null, "PERSONAL", "BOTH", "BUSINESS"] as const) expect(appSide(useFor, "off")).toBe("personal");
    expect(appSide("BOTH", "paused")).toBe("personal");
    expect(appSide("PERSONAL", "loading")).toBe("personal");
  });
  it("both: personal with the switch · business only: the business layout · waiting only for 'My business'", () => {
    expect(appSide("BOTH", "on")).toBe("both");
    expect(appSide("PERSONAL", "on")).toBe("both");
    expect(appSide("BUSINESS", "on")).toBe("business-only");
    expect(appSide("BUSINESS", "loading")).toBe("waiting");
  });
  it("a paused business: business only stays on the business side (the paused screen); both goes to the personal side", () => {
    expect(appSide("BUSINESS", "paused")).toBe("business-only");
    expect(appSide("BOTH", "paused")).toBe("personal");
    expect(appSide("PERSONAL", "paused")).toBe("personal");
    expect(appSide(null, "paused")).toBe("personal");
  });
  it("what the use choice shows now (currentUse)", () => {
    expect(currentUse("BUSINESS", "paused")).toBe("BUSINESS");
    expect(currentUse("BOTH", "paused")).toBe("PERSONAL");
    expect(currentUse("BUSINESS", "none")).toBe("PERSONAL");
    expect(currentUse("BUSINESS", "on")).toBe("BUSINESS");
    expect(currentUse(null, "on")).toBe("BOTH");
  });
});

describe("the add card", () => {
  it("a sale sets BOTH business fields, the category null, money in", () => {
    const checked = checkBusinessForm({ ...blankBusinessForm("SALE"), amountText: "12,500" }, NOW);
    expect(checked).toEqual({ ok: true, entry: expect.objectContaining({ type: "INCOME", amountKobo: 1_250_000, businessKind: "SALE", businessCategory: null, occurredAt: NOW.toISOString() }) });
  });
  it("a cost needs what it was for; money out", () => {
    const form = { ...blankBusinessForm("COST"), amountText: "6000" };
    expect(checkBusinessForm(form, NOW)).toEqual({ ok: false, problem: "category" });
    const ok = checkBusinessForm({ ...form, category: "TRANSPORT" }, NOW);
    expect(ok.ok && ok.entry).toMatchObject({ type: "EXPENSE", businessKind: "COST", businessCategory: "TRANSPORT" });
  });
  it("money taken out is money out of the business; capital is money in", () => {
    const draw = checkBusinessForm({ ...blankBusinessForm("OWNER_DRAW"), amountText: "5k" }, NOW);
    expect(draw.ok && draw.entry).toMatchObject({ type: "EXPENSE", amountKobo: 500_000, businessKind: "OWNER_DRAW" });
    const cap = checkBusinessForm({ ...blankBusinessForm("CAPITAL_IN"), amountText: "200000" }, NOW);
    expect(cap.ok && cap.entry).toMatchObject({ type: "INCOME", businessKind: "CAPITAL_IN", businessCategory: null });
  });
  it("says what is missing, never guesses an amount", () => {
    expect(checkBusinessForm(blankBusinessForm(), NOW)).toEqual({ ok: false, problem: "empty" });
    expect(checkBusinessForm({ ...blankBusinessForm(), amountText: "0" }, NOW)).toEqual({ ok: false, problem: "zero" });
    expect(singleAmount("sold 5 packs 12500")).toBeNull();
    expect(singleAmount("sold 12500")).toBe("12500");
  });
  it("switching kind drops a cost's category", () => {
    const f = { ...blankBusinessForm("COST"), category: "RENT" as const };
    expect(withBusinessKind(f, "SALE").category).toBeNull();
    expect(withBusinessKind(f, "COST").category).toBe("RENT");
  });
  it("knows when something was typed (so a closed sheet keeps it)", () => {
    expect(isBusinessFormFilled(blankBusinessForm())).toBe(false);
    expect(isBusinessFormFilled({ ...blankBusinessForm(), note: "rice" })).toBe(true);
  });
  it("typed words fill the card on the phone", () => {
    const read = fillFromWords(blankBusinessForm(), "sold 15000");
    expect(read.form.amountText).toBe("15000");
    expect(read.found.amount).toBe(true);
  });
  it("an edit keeps the time of day unless the day changed", () => {
    const e = sale(100_000, 16);
    const form = formFromEntry(e as LocalEntry & { businessKind: "SALE" }, NOW);
    const same = checkBusinessEdit(e, { ...form, amountText: "2000" }, NOW);
    expect(same.ok && same.changes).toEqual(expect.not.objectContaining({ occurredAt: expect.anything() }));
    const moved = checkBusinessEdit(e, { ...form, when: "yesterday" }, NOW);
    expect(moved.ok && moved.changes.occurredAt).toBeDefined();
  });
  it("names an entry by its cost's category or its kind", () => {
    expect(kindTitle(businessCopy, { businessKind: "COST", businessCategory: "RENT" })).toBe(businessCopy.categoryRent);
    expect(kindTitle(businessCopy, { businessKind: "OWNER_DRAW", businessCategory: null })).toBe(businessCopy.kindTakenOut);
  });
});

describe("the business Home figures", () => {
  it("today, this week (from Monday) and this month, from the phone's entries", () => {
    const f = homeFigures([sale(1_000_000, 16), cost(300_000, 16), sale(500_000, 14), sale(200_000, 2), cost(100_000, 13), capital(2_000_000)], null, NOW);
    expect(f.ranges.today.netProfitKobo).toBe(700_000);
    expect(f.ranges.week.netProfitKobo).toBe(1_200_000); // Mon 14 to Wed 16; Sunday 13 is last week
    expect(f.ranges.month.netProfitKobo).toBe(1_300_000);
    expect(f.week.map((d) => d.day)).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
    expect(f.week[1]).toMatchObject({ quiet: true, future: false });
    expect(f.week[2].today).toBe(true);
    expect(f.week[3].future).toBe(true);
    expect(f.todayEntries).toHaveLength(2);
    expect(f.isEmpty).toBe(false);
  });
  it("paid back: earned back of the money put in, as a whole percent, capped at 100", () => {
    expect(homeFigures([capital(1_000_000), sale(600_000), cost(100_000)], null, NOW).paidBackPercent).toBe(50);
    expect(homeFigures([capital(100_000), sale(600_000)], null, NOW).paidBackPercent).toBe(100);
    expect(homeFigures([sale(600_000)], null, NOW).paidBackPercent).toBeNull();
  });
  it("leaves deleted and personal entries out; empty with nothing logged", () => {
    const f = homeFigures([entry({ deleted: true }), entry({ businessKind: null })], null, NOW);
    expect(f.isEmpty).toBe(true);
    expect(f.todayEntries).toHaveLength(0);
  });
  it("'you keep ₦X of every ₦100' only with a profit", () => {
    expect(keepOf100(homeFigures([sale(1_000_000), cost(650_000)], null, NOW).ranges.today)).toBe(35);
    expect(keepOf100(homeFigures([sale(100_000), cost(650_000)], null, NOW).ranges.today)).toBeNull();
  });
});

describe("business activity", () => {
  const list = [sale(1_000_000, 16), cost(300_000, 15, "RENT"), capital(2_000_000, 1), entry({ businessKind: null, type: "EXPENSE" })];
  const title = (e: LocalEntry) => kindTitle(businessCopy, e);
  it("never shows a personal entry", () => expect(filterBusiness(list, NO_BUSINESS_FILTERS, title, NOW)).toHaveLength(3));
  it("filters by kind and by words (the category name counts)", () => {
    expect(filterBusiness(list, { ...NO_BUSINESS_FILTERS, kind: "COST" }, title, NOW)).toHaveLength(1);
    expect(filterBusiness(list, { ...NO_BUSINESS_FILTERS, query: "rent" }, title, NOW)).toHaveLength(1);
  });
  it("sales and costs only: capital is not a sale", () => expect(salesAndCosts(list)).toEqual({ salesKobo: 1_000_000, costsKobo: 300_000 }));
});

describe("the report and the statement", () => {
  it("works out the days the way the API does (weeks start on Monday)", () => {
    expect(reportRange("THIS_WEEK", "", "", NOW)).toEqual({ range: { first: "2026-12-14", last: "2026-12-16" } });
    expect(reportRange("LAST_WEEK", "", "", NOW)).toEqual({ range: { first: "2026-12-07", last: "2026-12-13" } });
    expect(reportRange("THIS_MONTH", "", "", NOW)).toEqual({ range: { first: "2026-12-01", last: "2026-12-16" } });
    expect(reportRange("LAST_MONTH", "", "", NOW)).toEqual({ range: { first: "2026-11-01", last: "2026-11-30" } });
  });
  it("custom days: both needed, in order, the first not in the future, the last cut at today", () => {
    expect(reportRange("CUSTOM", "", "2026-12-01", NOW)).toEqual({ problem: "pickDates" });
    expect(reportRange("CUSTOM", "2026-12-10", "2026-12-01", NOW)).toEqual({ problem: "datesOrder" });
    expect(reportRange("CUSTOM", "2026-12-20", "2026-12-24", NOW)).toEqual({ problem: "futureStart" });
    expect(reportRange("CUSTOM", "2026-12-10", "2026-12-24", NOW)).toEqual({ range: { first: "2026-12-10", last: "2026-12-16" } });
  });
  it("words and day counts", () => {
    expect(rangeWords({ first: "2026-12-01", last: "2026-12-16" })).toBe("1 Dec 2026 to 16 Dec 2026");
    expect(daysIn({ first: "2026-12-01", last: "2026-12-16" })).toBe(16);
  });
  it("the request sends the period, and the days only for custom", () => {
    expect(statementRequest("LAST_MONTH", "x", "y")).toEqual({ body: { period: "LAST_MONTH" } });
    expect(statementRequest("CUSTOM", "2026-12-01", "2026-12-16")).toEqual({ body: { period: "CUSTOM", from: "2026-12-01", to: "2026-12-16" } });
  });
  it("explains the server's reasons in its own words", () => {
    expect(statementProblem({ details: { reason: "STATEMENT_TOO_SOON" } })).toBe("tooSoon");
    expect(statementProblem({ details: { reason: "EMAIL_FAILED" } })).toBe("notReady");
    expect(statementProblem(new Error("x"))).toBeNull();
  });
  it("report figures for the days, empty when nothing is in them", () => {
    const r = reportFigures([sale(1_000_000, 16), cost(400_000, 2)], { first: "2026-12-14", last: "2026-12-16" }, null);
    expect(r.period.netProfitKobo).toBe(1_000_000);
    expect(r.complete).toBe(true);
    expect(reportFigures([sale(1_000_000, 2)], { first: "2026-12-14", last: "2026-12-16" }, null).isEmpty).toBe(true);
  });
});

describe("setting up and changing the business", () => {
  it("reads a typed day the Nigerian way (day first), and refuses one that is not real", () => {
    expect(readDay("6/11/2026")).toBe("2026-11-06");
    expect(readDay("6-11-2026")).toBe("2026-11-06");
    expect(readDay("6 Nov 2026")).toBe("2026-11-06");
    expect(readDay("2026-11-06")).toBe("2026-11-06");
    expect(readDay("31/2/2026")).toBeNull();
    expect(readDay("soon")).toBeNull();
    expect(dayBoxText("2026-11-06")).toBe("6/11/2026");
  });
  it("checks the name, the day and the cash", () => {
    expect(checkBusinessDetails({ name: " Ike's   Kitchen ", startedOn: "2026-11-06", cashText: "50k" }, "2026-12-16")).toEqual({ ok: true, value: { name: "Ike's Kitchen", startedOn: "2026-11-06", openingCashKobo: 5_000_000 } });
    expect(checkBusinessDetails({ name: "I", startedOn: "2027-01-01", cashText: "abc" }, "2026-12-16")).toEqual({ ok: false, problems: { name: "name-short", startedOn: "day-future", cash: "cash-unreadable" } });
    expect(checkBusinessDetails({ name: "Ike", startedOn: "", cashText: "" }, "2026-12-16")).toEqual({ ok: false, problems: { startedOn: "day-missing" } });
  });
  it("the money put in is a Capital entry on the start day", () => {
    expect(capitalEntry(5_000_000, "2026-12-16", NOW)).toMatchObject({ type: "INCOME", businessKind: "CAPITAL_IN", businessCategory: null, occurredAt: NOW.toISOString() });
    expect(new Date(capitalEntry(5_000_000, "2026-11-06", NOW).occurredAt ?? "").getDate()).toBe(6);
  });
  it("queues nothing for a business the server has not confirmed", () => {
    expect(canQueueBusinessEntry(null)).toBe(false);
    expect(canQueueBusinessEntry({ business: null })).toBe(false);
    expect(canQueueBusinessEntry({ business: {} })).toBe(true);
  });
  it("setup runs in the only safe order, and does nothing offline", async () => {
    const order: string[] = [];
    const steps = {
      create: async () => void order.push("create"),
      capital: capitalEntry(100, "2026-12-16", NOW),
      queue: async () => void order.push("queue"),
      stamp: async () => void order.push("stamp"),
    };
    expect(await finishBusinessSetup({ ...steps, online: false, exists: false })).toBe("offline");
    expect(order).toEqual([]);
    expect(await finishBusinessSetup({ ...steps, online: true, exists: false })).toBe("done");
    expect(order).toEqual(["create", "queue", "stamp"]);
  });
  it("a create that fails queues nothing (the money is never logged to a business that is not there)", async () => {
    const queue = jest.fn();
    await expect(finishBusinessSetup({ online: true, exists: false, create: () => Promise.reject(new Error("no")), capital: capitalEntry(100, "2026-12-16", NOW), queue, stamp: null })).rejects.toThrow();
    expect(queue).not.toHaveBeenCalled();
  });
});

describe("'What I use PennyPlan for' and the announcement", () => {
  it("plans each change as the web does", () => {
    expect(planUseForChange("PERSONAL", "on")).toEqual({ kind: "ask-off" });
    expect(planUseForChange("PERSONAL", "none")).toEqual({ kind: "save", useFor: "PERSONAL" });
    expect(planUseForChange("BUSINESS", "none")).toEqual({ kind: "create", useFor: "BUSINESS" });
    expect(planUseForChange("BOTH", "paused")).toEqual({ kind: "ask-resume", useFor: "BOTH" });
    expect(planUseForChange("BOTH", "on")).toEqual({ kind: "save", useFor: "BOTH" });
  });
  it("the announcement: settled, available, no business, not seen", () => {
    const yes = { settled: true, available: true, hasBusiness: false, seen: false };
    expect(showBusinessAnnouncement(yes)).toBe(true);
    for (const k of ["settled", "available"] as const) expect(showBusinessAnnouncement({ ...yes, [k]: false })).toBe(false);
    for (const k of ["hasBusiness", "seen"] as const) expect(showBusinessAnnouncement({ ...yes, [k]: true })).toBe(false);
    expect(announcementKey("u1")).toBe("pp-announce-business:u1");
  });
});
