import { draftFromCapture, firstAmount, isToday, offlineDraft, type CaptureResponse } from "./first-spend-draft";

const capture = (over: Partial<CaptureResponse["draft"]> = {}): CaptureResponse => ({
  id: "cap1",
  channel: "TEXT",
  status: "DRAFT",
  entryId: null,
  createdAt: "2026-12-26T09:12:00.000Z",
  transcript: null,
  draft: { amountKobo: 50_000, type: "EXPENSE", category: { id: "cat_airtime_data", key: "airtime_data", name: "Airtime", matched: "airtime" }, accountId: null, accountHint: null, occurredAt: "2026-12-26T09:12:00.000Z", note: "airtime", counterparty: null, confidence: 0.9, level: "high", reasons: [], canSave: true, ...over },
});

describe("the read-back from what the API read", () => {
  it("keeps the amount in kobo, with the category the API chose", () => {
    expect(draftFromCapture(capture())).toMatchObject({ captureId: "cap1", amountKobo: 50_000, categoryId: "cat_airtime_data", categoryName: "Airtime", offline: false });
  });
  it("is null when no amount was found, so the screen can ask kindly", () => {
    expect(draftFromCapture(capture({ canSave: false, amountKobo: null }))).toBeNull();
    expect(draftFromCapture(capture({ amountKobo: null }))).toBeNull();
    expect(draftFromCapture(capture({ amountKobo: 0 }))).toBeNull();
  });
  it("handles income and a missing category", () => expect(draftFromCapture(capture({ type: "INCOME", category: null }))).toMatchObject({ type: "INCOME", categoryId: null, categoryName: null }));
});

describe("with no signal", () => {
  it("finds the first number typed", () => {
    expect(firstAmount("rice 4500 and beans 300")).toBe("4500");
    expect(firstAmount("gave mama 5k")).toBe("5k");
    expect(firstAmount("no number")).toBe("");
  });
  it("logs the first amount, in kobo, with the words as the note", () => {
    const now = new Date("2026-12-26T10:00:00.000Z");
    expect(offlineDraft("bus 300", now)).toEqual({ captureId: null, amountKobo: 30_000, type: "EXPENSE", categoryId: null, categoryName: null, accountId: null, occurredAt: now.toISOString(), note: "bus 300", counterparty: null, confidence: null, offline: true });
    expect(offlineDraft("gave mama 5k")?.amountKobo).toBe(500_000);
  });
  it("is null with no amount in the words", () => expect(offlineDraft("airtime")).toBeNull());
});

it("knows today from another day", () => {
  const now = new Date(2026, 11, 26, 15);
  expect(isToday(new Date(2026, 11, 26, 8).toISOString(), now)).toBe(true);
  expect(isToday(new Date(2026, 11, 25, 23).toISOString(), now)).toBe(false);
});
