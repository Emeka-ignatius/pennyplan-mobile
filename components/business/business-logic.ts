import { dayKey, isoFromWhen, whenFromIso, type When } from "@/components/add/add-logic";
import { periodStart, matchesQuery, type Period } from "@/components/activity/filters";
import { TYPE_FOR_KIND, type BusinessCategory, type BusinessKind } from "@/lib/business/business-fields";
import { allTimeFigures, periodFigures, totalsOf, type AllTimeFigures, type BusinessMathEntry, type DayFigures, type PeriodFigures } from "@/lib/business/business-math";
import type { BusinessSells } from "@/lib/business/business-sells";
import { costCategoryFromWords, hasSignal, readBusinessWords } from "@/lib/business/business-words";
import { parseNairaInput } from "@/lib/money";
import type { businessCopy } from "@/lib/messages/business-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";
import type { EntryChanges, NewEntry } from "@/lib/offline-sync/outbox";

/**
 * The business screens' logic, kept pure so it is tested without a phone. Each part mirrors the web's file named beside it
 * (penny-plan/app/app/...), so the phone and the web count, check and word things the same way. Nothing here is stored:
 * profit, margin and the cash estimate are worked out each time with the shared business maths (lib/business, never edited).
 */

// ---- What the screens know about the business (web: _lib/my-business.ts) -----------------------------------------------
export interface KnownBusiness {
  name: string;
  startedOn: string;
  openingCashKobo: number | null;
  paused: boolean;
  /** what it sells (the Add sheet's suggestions); null: set up before the question was asked */
  sells: BusinessSells | null;
}
export type BusinessAnswer = { business: KnownBusiness | null } | null;

/**
 *  - loading: not known yet · off: no business to show · paused: turned off in Settings (entries kept) · on: a business to show
 * The server's answer wins; only when it could not be asked does the phone's last answer count. While waiting, nothing is
 * known, so a business turned off on another phone never flashes up as if it were on.
 */
export type MyBusiness = { status: "loading" | "off" } | { status: "paused" | "on"; business: KnownBusiness };

export function resolveMyBusiness({ answer, failed, saved }: { answer: BusinessAnswer | undefined; failed: boolean; saved: BusinessAnswer | undefined }): MyBusiness {
  const known = answer ?? (failed ? saved : undefined);
  if (known === undefined) return { status: "loading" };
  if (known === null || !known.business) return { status: "off" };
  return { status: known.business.paused ? "paused" : "on", business: known.business };
}

export type UseFor = "PERSONAL" | "BUSINESS" | "BOTH";

/**
 * Which layout the app shows (web: _lib/onboarding-path.ts `effectiveUse`, plus SPEC 13.1 item 3):
 *  - personal: the personal tabs only (no business, or someone with both who turned it off)
 *  - both: the personal tabs with the Personal | Business switch on Home
 *  - business-only: the business screens, with Home · Activity · ＋ · Report · Settings. A business-only person whose business is
 *    turned off stays here too and sees the "Your business is turned off" screen with one button to turn it on again (owner decision,
 *    Dec 2026; the web sends them to the personal side instead). They never use the personal side, so it is not shown to them.
 *  - waiting: someone who said "My business" whose business answer is not known yet (draw nothing rather than flash Home)
 */
export type AppSide = "personal" | "both" | "business-only" | "waiting";

export function appSide(useFor: UseFor | null | undefined, status: MyBusiness["status"]): AppSide {
  if (status === "on") return useFor === "BUSINESS" ? "business-only" : "both";
  if (status === "paused" && useFor === "BUSINESS") return "business-only";
  if (status === "loading" && useFor === "BUSINESS") return "waiting";
  return "personal";
}

// ---- The Add sheet's card (web: _lib/add/business-form.ts) -------------------------------------------------------------
export interface BusinessForm {
  kind: BusinessKind;
  amountText: string;
  /** only a cost has one */
  category: BusinessCategory | null;
  when: When;
  note: string;
  /** where the money went in or out (a label only; PennyPlan never links an account) */
  accountId: string | null;
}

export const blankBusinessForm = (kind: BusinessKind = "SALE"): BusinessForm => ({ kind, amountText: "", category: null, when: "today", note: "", accountId: null });

export const isBusinessFormFilled = (f: BusinessForm): boolean => f.amountText !== "" || f.note.trim() !== "" || f.category !== null;

/** A cost category belongs to a cost; moving to another tab drops it (what was typed stays). */
export const withBusinessKind = (f: BusinessForm, kind: BusinessKind): BusinessForm => ({ ...f, kind, category: kind === "COST" ? f.category : null });

/** Only a live business entry can be changed here (the personal side of a withdrawal has no business kind). */
export const isEditableBusinessEntry = (e: LocalEntry | undefined | null): e is LocalEntry & { businessKind: BusinessKind } => !!e && !e.deleted && !!e.businessKind;

export const formFromEntry = (e: LocalEntry & { businessKind: BusinessKind }, now: Date = new Date()): BusinessForm => ({
  kind: e.businessKind,
  amountText: String(e.amountKobo / 100),
  category: e.businessKind === "COST" ? (e.businessCategory ?? null) : null,
  when: whenFromIso(e.occurredAt, now),
  note: e.note ?? "",
  accountId: e.accountId ?? null,
});

/** The one amount in some words, or null when there is none or more than one (the preview declines rather than guess). */
export function singleAmount(text: string): string | null {
  const found = text.match(/\d(?:[\d,]*\d)?(?:\.\d{1,2})?(?:\s?[km]\b)?/gi);
  if (!found || found.length !== 1) return null;
  const amount = found[0].replace(/\s/g, "");
  return parseNairaInput(amount).ok ? amount : null;
}

export interface FilledFromWords {
  form: BusinessForm;
  found: { kind: boolean; amount: boolean; category: boolean };
}

/** Typed words fill the card (kind, the cost's category, one amount), with no signal needed. Nothing is saved. */
export function fillFromWords(form: BusinessForm, typed: string): FilledFromWords {
  const reading = readBusinessWords(typed, null);
  const signal = hasSignal(reading);
  const kind = signal ? reading.kind : form.kind;
  const category = kind === "COST" ? (signal ? reading.category : form.category) : null;
  const amount = singleAmount(reading.text);
  const note = form.note.trim() ? form.note : reading.text.trim();
  return {
    form: { ...form, kind, category, amountText: amount ?? form.amountText, note },
    found: { kind: signal, amount: amount !== null, category: kind === "COST" && category !== null },
  };
}

export type BusinessFormProblem = "empty" | "unreadable" | "zero" | "too-big" | "category";
export type BusinessFormCheck = { ok: true; entry: NewEntry } | { ok: false; problem: BusinessFormProblem };

/**
 * The card, as an entry ready for the outbox, or what to ask the person to fix. The kind decides the type, as on the server,
 * and BOTH business fields are always set (the category is null for anything but a cost).
 */
export function checkBusinessForm(form: BusinessForm, now: Date = new Date()): BusinessFormCheck {
  const amount = parseNairaInput(form.amountText.replace(/\.$/, ""));
  if (!amount.ok) return { ok: false, problem: amount.reason };
  if (form.kind === "COST" && !form.category) return { ok: false, problem: "category" };
  return {
    ok: true,
    entry: {
      type: TYPE_FOR_KIND[form.kind],
      amountKobo: amount.kobo,
      occurredAt: isoFromWhen(form.when, now),
      note: form.note,
      accountId: form.accountId,
      businessKind: form.kind,
      businessCategory: form.kind === "COST" ? form.category : null,
    },
  };
}

export type BusinessEditCheck = { ok: true; changes: EntryChanges } | { ok: false; problem: BusinessFormProblem };

/** What to send for a changed card. The time of day is left alone unless the entry moved to another day. */
export function checkBusinessEdit(entry: LocalEntry, form: BusinessForm, now: Date = new Date()): BusinessEditCheck {
  const checked = checkBusinessForm(form, now);
  if (!checked.ok) return checked;
  const next = checked.entry;
  const sameDay = form.when === whenFromIso(entry.occurredAt, now);
  return {
    ok: true,
    changes: {
      type: next.type,
      amountKobo: next.amountKobo,
      note: next.note,
      accountId: next.accountId,
      businessKind: next.businessKind,
      businessCategory: next.businessCategory ?? null,
      ...(sameDay ? {} : { occurredAt: next.occurredAt }),
    },
  };
}

// ---- Names (web: _lib/business-category-name.ts, business-entry-line.tsx) ----------------------------------------------
type Words = typeof businessCopy;

export const categoryName = (b: Words, c: BusinessCategory): string =>
  ({
    STOCK: b.categoryStock,
    PACKAGING: b.categoryPackaging,
    SPOILAGE: b.categorySpoilage,
    TRANSPORT: b.categoryTransport,
    DELIVERY: b.categoryDelivery,
    RENT: b.categoryRent,
    STAFF: b.categoryStaff,
    UTILITIES: b.categoryUtilities,
    ELECTRICITY: b.categoryElectricity,
    WATER: b.categoryWater,
    DATA_AIRTIME: b.categoryDataAirtime,
    EQUIPMENT: b.categoryEquipment,
    REPAIRS: b.categoryRepairs,
    SUPPLIES: b.categorySupplies,
    MARKETING: b.categoryMarketing,
    FEES: b.categoryFees,
    LEVIES: b.categoryLevies,
    OTHER: b.categoryOther,
  })[c];

/** What a business entry is called in a list: the cost's category, or the kind. Search looks in this too. */
export const kindTitle = (b: Words, e: Pick<LocalEntry, "businessKind" | "businessCategory">): string =>
  e.businessKind === "COST" ? categoryName(b, e.businessCategory ?? "OTHER") : e.businessKind === "SALE" ? b.kindSale : e.businessKind === "CAPITAL_IN" ? b.kindCapital : b.kindTakenOut;

// ---- The Business home (web: business/_lib/business-home.ts) -----------------------------------------------------------
/** How many of the phone's business entries the screens read. A business with more gets no all-time lines (never guessed). */
export const BUSINESS_READ_LIMIT = 10_000;

export function toMathEntries(entries: readonly LocalEntry[]): BusinessMathEntry[] {
  return entries.flatMap((e): BusinessMathEntry[] =>
    e.businessKind && !e.deleted ? [{ kind: e.businessKind, category: e.businessKind === "COST" ? (e.businessCategory ?? "OTHER") : null, amountKobo: e.amountKobo, day: dayKey(new Date(e.occurredAt)) }] : [],
  );
}

const daysBefore = (now: Date, n: number): Date => {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return d;
};
/** Monday of this week, on the phone's calendar (weeks start on Monday, as the API's statements do). */
export const mondayOf = (now: Date): Date => daysBefore(new Date(now.getFullYear(), now.getMonth(), now.getDate()), (now.getDay() + 6) % 7);

export type HomeRange = "today" | "week" | "month";

export interface WeekBar {
  day: string;
  /** 0 Monday … 6 Sunday */
  index: number;
  netProfitKobo: number;
  /** nothing logged that day */
  quiet: boolean;
  /** a day not reached yet */
  future: boolean;
  today: boolean;
}

export interface HomeFigures {
  monthName: string;
  ranges: Record<HomeRange, PeriodFigures>;
  week: WeekBar[];
  /** null when the phone may not hold every entry (then the lines that need all of them are hidden, not guessed) */
  allTime: AllTimeFigures | null;
  /** whole percent of the money put in that has been earned back, capped at 100; null with no money put in */
  paidBackPercent: number | null;
  todayEntries: LocalEntry[];
  isEmpty: boolean;
}

/** Everything the Business home shows, from the entries on the phone (works with no signal; counts an entry at once). */
export function homeFigures(entries: readonly LocalEntry[], openingCashKobo: number | null, now: Date = new Date()): HomeFigures {
  const math = toMathEntries(entries);
  const today = dayKey(now);
  const monday = mondayOf(now);
  const sunday = daysBefore(monday, -6);
  const weekRows = periodFigures(math, dayKey(monday), dayKey(sunday)).daily;
  const logged = new Set(math.map((e) => e.day));
  const complete = entries.length < BUSINESS_READ_LIMIT;
  const allTime = complete ? allTimeFigures(totalsOf(math), openingCashKobo) : null;
  const paidBackPercent = allTime && allTime.earnedBackKobo !== null && allTime.capitalInKobo > 0 ? Math.min(100, Math.floor((allTime.earnedBackKobo * 100) / allTime.capitalInKobo)) : null;
  return {
    monthName: now.toLocaleDateString("en-NG", { month: "long" }),
    ranges: {
      today: periodFigures(math, today, today),
      week: periodFigures(math, dayKey(monday), today),
      month: periodFigures(math, `${today.slice(0, 7)}-01`, today),
    },
    week: weekRows.map((row: DayFigures, index) => ({ day: row.day, index, netProfitKobo: row.netProfitKobo, quiet: !logged.has(row.day), future: row.day > today, today: row.day === today })),
    allTime,
    paidBackPercent,
    todayEntries: entries.filter((e) => e.businessKind && !e.deleted && dayKey(new Date(e.occurredAt)) === today),
    isEmpty: math.length === 0,
  };
}

/** "You keep ₦35 of every ₦100": the margin, in naira of every ₦100 sold. Null with no sales or a loss. */
export const keepOf100 = (p: PeriodFigures): number | null => (p.marginPercent === null || p.marginPercent < 0 ? null : p.marginPercent);

// ---- Business activity (web: business/_lib/activity.ts) ---------------------------------------------------------------
export type KindFilter = "ALL" | BusinessKind;
export interface BusinessFilters {
  period: Period;
  kind: KindFilter;
  query: string;
}
export const NO_BUSINESS_FILTERS: BusinessFilters = { period: "ALL", kind: "ALL", query: "" };
export const isFilteringBusiness = (f: BusinessFilters): boolean => f.period !== "ALL" || f.kind !== "ALL" || f.query.trim() !== "";

export function filterBusiness(entries: readonly LocalEntry[], f: BusinessFilters, titleOf: (e: LocalEntry) => string, now: Date = new Date()): LocalEntry[] {
  const start = periodStart(f.period, now)?.getTime() ?? null;
  return entries.filter((e) => {
    if (e.deleted || !e.businessKind) return false; // a personal entry never shows here, whatever was handed in
    if (start !== null && Date.parse(e.occurredAt) < start) return false;
    if (f.kind !== "ALL" && e.businessKind !== f.kind) return false;
    return matchesQuery(e, f.query, titleOf(e));
  });
}

/** Sales and costs only: capital put in is not a sale and money taken out is not a cost. */
export function salesAndCosts(entries: readonly Pick<LocalEntry, "businessKind" | "amountKobo">[]): { salesKobo: number; costsKobo: number } {
  let salesKobo = 0;
  let costsKobo = 0;
  for (const e of entries) {
    if (e.businessKind === "SALE") salesKobo += e.amountKobo;
    else if (e.businessKind === "COST") costsKobo += e.amountKobo;
  }
  return { salesKobo, costsKobo };
}

// ---- The report (web: business/_lib/report.ts, activity/_lib/statement.ts) ---------------------------------------------
export type StatementChoice = "THIS_WEEK" | "LAST_WEEK" | "THIS_MONTH" | "LAST_MONTH" | "CUSTOM";
export interface ReportRange {
  first: string;
  last: string;
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const number = (day: string): number => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};
const text = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10);

/** "1 Dec 2026", the same way the PDF writes a day. */
export const dayWords = (day: string): string => {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
export const rangeWords = (r: ReportRange): string => (r.first === r.last ? dayWords(r.first) : `${dayWords(r.first)} to ${dayWords(r.last)}`);
export const daysIn = (r: ReportRange): number => number(r.last) - number(r.first) + 1;

export type StatementBody = { period: StatementChoice; from?: string; to?: string };

export function statementRequest(period: StatementChoice, from: string, to: string): { body: StatementBody } | { problem: "pickDates" | "datesOrder" } {
  if (period !== "CUSTOM") return { body: { period } };
  if (!from || !to) return { problem: "pickDates" };
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  if (!(days >= 1 && days <= 366)) return { problem: "datesOrder" };
  return { body: { period, from, to } };
}

const BY_REASON = { STATEMENT_TOO_SOON: "tooSoon", STATEMENT_LIMIT: "limit", NO_EMAIL: "noEmail", EMAIL_NOT_SET_UP: "notReady", EMAIL_FAILED: "notReady", STATEMENT_TOO_BIG: "tooBig" } as const;
export type StatementProblem = (typeof BY_REASON)[keyof typeof BY_REASON];

/** Which statement line explains why the server would not send it, or null (the usual kind messages cover the rest). */
export function statementProblem(error: unknown): StatementProblem | null {
  const reason = (error as { details?: { reason?: unknown } } | null)?.details?.reason;
  return typeof reason === "string" && reason in BY_REASON ? BY_REASON[reason as keyof typeof BY_REASON] : null;
}

/** The days a report covers, worked out the way the API works out a statement's, so the screen and the PDF agree. */
export function reportRange(choice: StatementChoice, from: string, to: string, now: Date = new Date()): { range: ReportRange } | { problem: "pickDates" | "datesOrder" | "futureStart" } {
  const today = number(dayKey(now));
  if (choice === "CUSTOM") {
    const checked = statementRequest("CUSTOM", from, to);
    if ("problem" in checked) return checked;
    if (number(from) > today) return { problem: "futureStart" };
    return { range: { first: from, last: text(Math.min(number(to), today)) } };
  }
  const month = dayKey(now).slice(0, 7);
  const monday = today - ((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getDay() + 6) % 7);
  if (choice === "THIS_WEEK") return { range: { first: text(monday), last: text(today) } };
  if (choice === "LAST_WEEK") return { range: { first: text(monday - 7), last: text(monday - 1) } };
  const firstOfMonth = number(`${month}-01`);
  if (choice === "THIS_MONTH") return { range: { first: text(firstOfMonth), last: text(today) } };
  const lastMonthEnd = firstOfMonth - 1;
  return { range: { first: `${text(lastMonthEnd).slice(0, 7)}-01`, last: text(lastMonthEnd) } };
}

export interface ReportFigures {
  period: PeriodFigures;
  allTime: AllTimeFigures | null;
  /** false when the range reaches back past the oldest entry read, so the period's figures may be short */
  complete: boolean;
  isEmpty: boolean;
}

export function reportFigures(entries: readonly LocalEntry[], range: ReportRange, openingCashKobo: number | null): ReportFigures {
  const math = toMathEntries(entries);
  const atLimit = entries.length >= BUSINESS_READ_LIMIT;
  const oldest = entries.length ? dayKey(new Date(entries[entries.length - 1].occurredAt)) : null;
  const complete = !atLimit || (oldest !== null && range.first > oldest);
  return {
    period: periodFigures(math, range.first, range.last),
    allTime: atLimit ? null : allTimeFigures(totalsOf(math), openingCashKobo),
    complete,
    isEmpty: !math.some((e) => e.day >= range.first && e.day <= range.last),
  };
}

// ---- Setting up and changing the business (web: _lib/business-setup.ts, settings/_lib/business-form.ts) ----------------
export const NAME_MIN = 2;
export const NAME_MAX = 40;

export interface DetailsForm {
  name: string;
  /** a calendar day, "2026-12-08" (empty or unreadable when the box could not be read) */
  startedOn: string;
  cashText: string;
}
export type DetailsProblem = "name-short" | "name-long" | "day-missing" | "day-future" | "cash-unreadable" | "cash-zero" | "cash-too-big";
export type DetailsResult = { ok: true; value: { name: string; startedOn: string; openingCashKobo: number | null } } | { ok: false; problems: Partial<Record<"name" | "startedOn" | "cash", DetailsProblem>> };

/** Same limits as the API: name 2 to 40 letters, a start day not in the future, cash as whole kobo or none. */
export function checkBusinessDetails(form: DetailsForm, today: string = dayKey(new Date())): DetailsResult {
  const problems: Extract<DetailsResult, { ok: false }>["problems"] = {};
  const name = form.name.trim().replace(/\s+/g, " ");
  if (name.length < NAME_MIN) problems.name = "name-short";
  else if (name.length > NAME_MAX) problems.name = "name-long";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startedOn)) problems.startedOn = "day-missing";
  else if (form.startedOn > today) problems.startedOn = "day-future";
  let openingCashKobo: number | null = null;
  if (form.cashText.trim()) {
    const cash = parseNairaInput(form.cashText);
    if (cash.ok) openingCashKobo = cash.kobo;
    else problems.cash = cash.reason === "unreadable" ? "cash-unreadable" : cash.reason === "zero" ? "cash-zero" : "cash-too-big";
  }
  if (Object.keys(problems).length > 0) return { ok: false, problems };
  return { ok: true, value: { name, startedOn: form.startedOn, openingCashKobo } };
}

export const detailsProblemText = (b: Words, p: DetailsProblem): string =>
  ({ "name-short": b.nameShort, "name-long": b.nameLong, "day-missing": b.dayMissing, "day-future": b.dayFuture, "cash-unreadable": b.cashUnreadable, "cash-zero": b.cashZero, "cash-too-big": b.cashTooBig })[p];

const MONTH_WORDS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * A day typed in a box, read the Nigerian way (day first): "6/11/2026", "6-11-2026", "6 Nov 2026", or "2026-11-06". The
 * phone has no date picker yet in this branch, so the box takes words. Returns "YYYY-MM-DD", or null when it is not a real day.
 */
export function readDay(typed: string): string | null {
  const t = typed.trim().toLowerCase();
  let y: number;
  let m: number;
  let d: number;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/.exec(t))) [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = /^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/.exec(t)) && MONTH_WORDS.includes(match[2])) [d, m, y] = [Number(match[1]), MONTH_WORDS.indexOf(match[2]) + 1, Number(match[3])];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d || y < 1900) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** The money put in to start, as a capital entry dated the start day. Not a sale, and never in personal totals. */
/** A saved day ("2026-11-06") as the box shows it, the way readDay reads it back ("6/11/2026"). */
export const dayBoxText = (day: string): string => {
  const [y, m, d] = day.split("-").map(Number);
  return `${d}/${m}/${y}`;
};

/**
 * What the person uses PennyPlan for, as the app treats it now (the web's effectiveUse): business answers count only while it is on,
 * except that a business-only person with the business turned off is still business only (they stay on the paused screen, see appSide).
 */
export const currentUse = (useFor: UseFor | null | undefined, business: BusinessNow): UseFor =>
  business === "paused" && useFor === "BUSINESS" ? "BUSINESS" : business !== "on" ? "PERSONAL" : useFor === "BUSINESS" ? "BUSINESS" : "BOTH";

export const capitalEntry = (amountKobo: number, startedOn: string, now: Date = new Date()): NewEntry => ({
  type: "INCOME",
  amountKobo,
  occurredAt: isoFromWhen(startedOn === dayKey(now) ? "today" : startedOn, now),
  note: "",
  businessKind: "CAPITAL_IN",
  businessCategory: null,
});

/**
 * May a business entry be put in the outbox? Only when the server has confirmed the business: a business entry that reaches the
 * server before its business exists is saved as the person's own money, so this is the guard that stops it.
 */
export const canQueueBusinessEntry = (state: { business: unknown } | null | undefined): boolean => !!state?.business;

export interface BusinessSetupSteps {
  online: boolean;
  exists: boolean;
  create: () => Promise<unknown>;
  capital: NewEntry | null;
  queue: (entry: NewEntry) => Promise<unknown>;
  /** for a business-only person, this is what finishes setup; null otherwise */
  stamp: (() => Promise<unknown>) | null;
}

/** "Your business" Continue, in the only safe order: the business, then the capital entry, then the mark. Offline: nothing. */
export async function finishBusinessSetup({ online, exists, create, capital, queue, stamp }: BusinessSetupSteps): Promise<"done" | "offline"> {
  if (!online) return "offline";
  if (!exists) await create();
  if (capital) await queue(capital);
  if (stamp) await stamp();
  return "done";
}

// ---- "What I use PennyPlan for" (web: _lib/use-for-change.ts) ---------------------------------------------------------
export type BusinessNow = "none" | "on" | "paused";
export type UseForChange = { kind: "save"; useFor: UseFor } | { kind: "create"; useFor: "BUSINESS" | "BOTH" } | { kind: "ask-resume"; useFor: "BUSINESS" | "BOTH" } | { kind: "ask-off" };

export function planUseForChange(choice: UseFor, business: BusinessNow): UseForChange {
  if (choice === "PERSONAL") return business === "on" ? { kind: "ask-off" } : { kind: "save", useFor: "PERSONAL" };
  if (business === "none") return { kind: "create", useFor: choice };
  if (business === "paused") return { kind: "ask-resume", useFor: choice };
  return { kind: "save", useFor: choice };
}

// ---- The "Business mode is new" pop-up (web: _lib/announcements.ts) ----------------------------------------------------
/**
 * Only where the server has Business mode and the person never turned it on, once they have settled in (set up, past the Home
 * tour), and only once per person on this phone. The phone has no debts pop-up, so the web's `debtsClear` is always true here.
 */
export const showBusinessAnnouncement = (f: { settled: boolean; available: boolean; hasBusiness: boolean; seen: boolean }): boolean => f.settled && f.available && !f.hasBusiness && !f.seen;

/** The web's `announcementMemory("business", userId)` key, so the rule reads the same. */
export const announcementKey = (userId: string) => `pp-announce-business:${userId}`;

// ---- What the designer's screens add (B1-BusinessHome, B1-AddSale, B1-BusinessActivity, B2-Report) ----------------------

/**
 * "Penny's tip: at this pace it's all back by mid-March." From the profit earned back since the business started, the day the
 * rest would be back at the same pace, as early / mid / late in a month. Null when it can't be said honestly: nothing put in,
 * nothing earned back yet, under a week of history, or more than two years away. "all-back" once all of it has come back.
 */
export type PaceTip = { kind: "all-back" } | { kind: "by"; part: "early" | "mid" | "late"; month: number; year: number };

export function paceTip(f: { capitalInKobo: number; earnedBackKobo: number | null }, startedOn: string, now: Date = new Date()): PaceTip | null {
  if (f.capitalInKobo <= 0 || f.earnedBackKobo === null || f.earnedBackKobo <= 0) return null;
  if (f.earnedBackKobo >= f.capitalInKobo) return { kind: "all-back" };
  const [y, m, d] = startedOn.split("-").map(Number);
  if (!y || !m || !d) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today.getTime() - new Date(y, m - 1, d).getTime()) / 86_400_000) + 1;
  if (days < 7) return null;
  const perDay = f.earnedBackKobo / days;
  const left = Math.ceil((f.capitalInKobo - f.earnedBackKobo) / perDay);
  if (left > 730) return null;
  const at = new Date(today);
  at.setDate(at.getDate() + left);
  const day = at.getDate();
  return { kind: "by", part: day <= 10 ? "early" : day <= 20 ? "mid" : "late", month: at.getMonth(), year: at.getFullYear() };
}

/** What a sale was called, tidied for counting: "Jollof rice " and "jollof rice" are one item. */
const itemKey = (note: string): string => note.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * The item chips of "What was sold" (B1-AddSale): the names of recent sales on this phone, newest first, each once, at most `max`.
 * Nothing new is stored: an item is simply what a sale was called.
 */
export function recentItems(entries: readonly LocalEntry[], max = 6): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const e of entries) {
    if (e.deleted || e.businessKind !== "SALE" || !e.note?.trim()) continue;
    const name = e.note.trim().replace(/\s+/g, " ");
    if (name.length > 30) continue;
    const key = itemKey(name);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(name);
    if (items.length >= max) break;
  }
  return items;
}

/** Most item chips "What was sold" shows (not counting "+ New item", which always stays). */
export const ITEM_CHIPS_MAX = 12;

/**
 * The "What was sold" chips (B1-AddSale, owner decision 29 Dec 2026): what is on the card now (when it is a new name), then the
 * person's own recent items, then the suggestions for what the business sells, each name once (case and spaces ignored), at most
 * `max`. Own items always come before suggestions; a business that has not said what it sells (or sells Other) gets none.
 */
export function saleItemChips({ current, recent, suggestions, max = ITEM_CHIPS_MAX }: { current?: string; recent: readonly string[]; suggestions: readonly string[]; max?: number }): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  // what is on the card leads only when it is a new name, so tapping a chip never moves it
  const known = [...recent, ...suggestions].some((n) => itemKey(n) === itemKey(current ?? ""));
  for (const raw of [known ? "" : (current ?? ""), ...recent, ...suggestions]) {
    const name = raw.trim().replace(/\s+/g, " ");
    const key = itemKey(name);
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= max) break;
  }
  return out;
}

export interface SoldItem {
  name: string;
  salesKobo: number;
  /** whole percent of all sales in the days */
  percent: number;
}

/** "What sold most" (B2-Report): sales in the days grouped by what they were called, the top `max`. Sales with no words are left out. */
export function soldMost(entries: readonly LocalEntry[], range: ReportRange, max = 3): SoldItem[] {
  const by = new Map<string, { name: string; kobo: number }>();
  let total = 0;
  for (const e of entries) {
    if (e.deleted || e.businessKind !== "SALE") continue;
    const day = dayKey(new Date(e.occurredAt));
    if (day < range.first || day > range.last) continue;
    total += e.amountKobo;
    const name = e.note?.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = itemKey(name);
    const row = by.get(key) ?? { name, kobo: 0 };
    row.kobo += e.amountKobo;
    by.set(key, row);
  }
  return [...by.values()]
    .sort((a, b) => b.kobo - a.kobo)
    .slice(0, max)
    .map((r) => ({ name: r.name, salesKobo: r.kobo, percent: total > 0 ? Math.round((r.kobo * 100) / total) : 0 }));
}

/** "1–26 Dec 2026", "22–26 Dec", "6 Nov – 26 Dec 2026": the report's days, short (B2-Report's subtitle). */
export function shortSpan(r: ReportRange, now: Date = new Date()): string {
  const [y1, m1, d1] = r.first.split("-").map(Number);
  const [y2, m2, d2] = r.last.split("-").map(Number);
  const year = y2 === now.getFullYear() && y1 === y2 && m1 === m2 && m2 === now.getMonth() + 1 && d2 - d1 < 7 ? "" : ` ${y2}`;
  if (r.first === r.last) return `${d1} ${MONTHS[m1 - 1]}${year}`;
  if (y1 === y2 && m1 === m2) return `${d1}–${d2} ${MONTHS[m2 - 1]}${year}`;
  if (y1 === y2) return `${d1} ${MONTHS[m1 - 1]} – ${d2} ${MONTHS[m2 - 1]} ${y2}`;
  return `${dayWords(r.first)} – ${dayWords(r.last)}`;
}

/** The report's four choices (B2-Report): This week · This month · Last month · All time. */
export type ReportChoice = "week" | "month" | "last" | "all";

/** The days of a choice, and what to ask the statement email for. "All time" runs from the start day to today. */
export function reportChoiceRange(choice: ReportChoice, startedOn: string, now: Date = new Date()): { range: ReportRange; body: StatementBody | null } {
  if (choice === "all") {
    const today = dayKey(now);
    const first = /^\d{4}-\d{2}-\d{2}$/.test(startedOn) && startedOn <= today ? startedOn : today;
    const range = { first, last: today };
    return { range, body: daysIn(range) <= 366 ? { period: "CUSTOM", from: first, to: today } : null };
  }
  const period: StatementChoice = choice === "week" ? "THIS_WEEK" : choice === "month" ? "THIS_MONTH" : "LAST_MONTH";
  const r = reportRange(period, "", "", now);
  return { range: "range" in r ? r.range : { first: dayKey(now), last: dayKey(now) }, body: { period } };
}

/** "Wed 24 Dec": a day as the report's best and slowest day cards write it. */
export const shortDay = (day: string): string => {
  const [y, m, d] = day.split("-").map(Number);
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(y, m - 1, d).getDay()];
  return `${weekday} ${d} ${MONTHS[m - 1]}`;
};

/** Business activity's filter (B1-BusinessActivity): All · Sales · Costs · Money in (put in) · Money out (taken out). */
export type ActivityFilter = "all" | "sales" | "costs" | "in" | "out";
export const KIND_OF_FILTER: Record<ActivityFilter, KindFilter> = { all: "ALL", sales: "SALE", costs: "COST", in: "CAPITAL_IN", out: "OWNER_DRAW" };

/** Each day's profit (sales minus costs), from ALL the day's entries, whatever the filter shows. */
export function profitByDay(entries: readonly LocalEntry[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of entries) {
    if (e.deleted || !e.businessKind) continue;
    const day = dayKey(new Date(e.occurredAt));
    const sign = e.businessKind === "SALE" ? 1 : e.businessKind === "COST" ? -1 : 0;
    if (sign) out.set(day, (out.get(day) ?? 0) + sign * e.amountKobo);
    else if (!out.has(day)) out.set(day, 0);
  }
  return out;
}

const AMOUNT_TOKEN = /\d(?:[\d,]*\d)?(?:\.\d{1,2})?(?:\s?[km]\b)?/gi;

/**
 * The amount in some words: the one amount, or with several numbers ("sold 5 packs 12500") the biggest, which is the money; the
 * small ones are counts. Returns the text of it as typed, or null.
 */
export function wordsAmount(text: string): string | null {
  return amountToken(text)?.text ?? null;
}

function amountToken(text: string): { text: string; index: number; length: number } | null {
  let best: { text: string; index: number; length: number; kobo: number } | null = null;
  for (const m of text.matchAll(AMOUNT_TOKEN)) {
    const t = m[0].replace(/\s/g, "");
    const read = parseNairaInput(t);
    if (read.ok && (!best || read.kobo > best.kobo)) best = { text: t, index: m.index ?? 0, length: m[0].length, kobo: read.kobo };
  }
  return best;
}

/**
 * The words box fills the card as the person types (B1-AddSale: "✓ Filled in from your words"). Each change reads the words again
 * from the card as it was before the words touched it (`base`), so deleting a word undoes what it filled. The amount comes from
 * the words; the kind changes only when the words say sale, money put in or money taken out outright, or name a cost while on the
 * Sale tab ("rice and oil 20000"), so "took 15k for rent" on the Took out tab stays there. The note is the words without the
 * amount, unless the person picked an item or wrote one.
 */
export function applyWords(base: BusinessForm, typed: string): { form: BusinessForm; filledAmount: boolean } {
  if (!typed.trim()) return { form: base, filledAmount: false };
  const reading = readBusinessWords(typed, null);
  const named = reading.category ?? costCategoryFromWords(reading.text);
  const kind: BusinessKind = reading.kind !== "COST" ? reading.kind : base.kind === "SALE" && named ? "COST" : base.kind;
  const token = amountToken(reading.text);
  const amount = token?.text ?? null;
  let words = token ? reading.text.slice(0, token.index) + " " + reading.text.slice(token.index + token.length) : reading.text;
  words = words.replace(/^\s*(sold|sell|selling)\b/i, "").replace(/\s+/g, " ").trim();
  return {
    form: {
      ...base,
      kind,
      category: kind === "COST" ? (named ?? base.category) : null,
      amountText: amount ?? base.amountText,
      note: base.note.trim() ? base.note : words,
    },
    filledAmount: amount !== null,
  };
}
