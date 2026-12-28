import type { CaptureResponse } from "@/lib/queries/capture";

import { blankDraft, draftFromCapture, draftOnPhone, fitCategory, isoFromWhen, needsCard, pressOnWords, readOnPhone, savedName, suggestedCategories, whenFromIso, withLastAccount, withType } from "./add-logic";

const capture = (draft: Partial<CaptureResponse["draft"]> = {}, extra: Partial<CaptureResponse> = {}): CaptureResponse => ({
  id: "cap-1",
  channel: "TEXT",
  status: "DRAFT",
  entryId: null,
  createdAt: "2026-12-26T09:00:00.000Z",
  draft: {
    amountKobo: 450000,
    type: "EXPENSE",
    category: { id: "cat_food", key: "food", name: "Food", matched: "rice" },
    accountId: null,
    accountHint: null,
    occurredAt: "2026-12-26T09:00:00.000Z",
    note: "rice",
    counterparty: null,
    confidence: 0.92,
    level: "high",
    reasons: [],
    canSave: true,
    ...draft,
  },
  ...extra,
});

describe("the keypad edits the number at the end of the words", () => {
  it("adds digits after the words, with one space", () => {
    let t = "rice";
    for (const k of ["4", "5", "0", "0"] as const) t = pressOnWords(t, k);
    expect(t).toBe("rice 4500");
    expect(pressOnWords("rice ", "4")).toBe("rice 4");
    expect(pressOnWords("", "7")).toBe("7");
  });

  it("k adds three zeros and 000 needs a digit first, as on every keypad", () => {
    expect(pressOnWords("bus 3", "k")).toBe("bus 3000");
    expect(pressOnWords("bus", "000")).toBe("bus");
    expect(pressOnWords("bus", "k")).toBe("bus");
    expect(pressOnWords("bus", "0")).toBe("bus"); // no leading zeros: "0" never starts a number
  });

  it("backspace takes off the last character, word or digit", () => {
    expect(pressOnWords("rice 45", "back")).toBe("rice 4");
    expect(pressOnWords("rice", "back")).toBe("ric");
    expect(pressOnWords("", "back")).toBe("");
  });

  it("never makes an amount too large to keep", () => {
    expect(pressOnWords("rice 20000000", "0")).toBe("rice 20000000");
  });
});

describe("reading on the phone (no signal)", () => {
  it("finds the amount and keeps the words as the note", () => {
    expect(readOnPhone("rice 4500")).toEqual({ amountKobo: 450000, words: "rice" });
    expect(readOnPhone("gave mama 5k")).toEqual({ amountKobo: 500000, words: "gave mama" });
    expect(readOnPhone("bus 1,500 yesterday")).toEqual({ amountKobo: 150000, words: "bus yesterday" });
    expect(readOnPhone("just words")).toEqual({ amountKobo: null, words: "just words" });
  });

  it("makes a card that says it was read on the phone, with the person's choices", () => {
    const d = draftOnPhone("rice 4500", { categoryId: "cat_food", type: "EXPENSE" });
    expect(d).toMatchObject({ amountKobo: 450000, note: "rice", categoryId: "cat_food", offline: true, captureId: null, heard: "rice 4500" });
  });
});

describe("the API's reading as a card", () => {
  it("takes the reading, and the person's own choices win", () => {
    const now = new Date("2026-12-26T10:00:00.000Z");
    const d = draftFromCapture(capture({ accountId: "acc-opay" }), "rice 4500", { categoryId: "cat_shopping" }, now);
    expect(d).toMatchObject({ amountKobo: 450000, categoryId: "cat_shopping", accountId: "acc-opay", captureId: "cap-1", note: "rice", heard: "rice 4500", when: "today", source: "MANUAL" });
  });

  it("a bank alert is saved as an alert", () => {
    expect(draftFromCapture(capture({}, { channel: "ALERT" }), "GTBank Debit").source).toBe("ALERT");
  });

  it("no amount found leaves the amount empty for the card to ask", () => {
    expect(draftFromCapture(capture({ canSave: false, amountKobo: null }), "rice").amountKobo).toBeNull();
  });

  // 16 Dec 2026, on the owner's phone: an expense with "Gifts received" was saved from a credit alert and refused by the server.
  describe("never pairs a type with a category of the other kind", () => {
    const GIFTS = { id: "cat_gifts_received", key: "gifts_received", name: "Gifts received", matched: null };
    const kinds: Record<string, "EXPENSE" | "INCOME"> = { cat_food: "EXPENSE", cat_transport: "EXPENSE", cat_gifts_received: "INCOME" };
    const kindOf = (id: string) => kinds[id];
    const credit = capture({ type: "INCOME", category: GIFTS, note: "From Opay" }, { channel: "ALERT" });

    it("with nothing chosen, the reading decides: money in stays money in, with its category", () => {
      expect(draftFromCapture(credit, "alert", {}, new Date(), kindOf)).toMatchObject({ type: "INCOME", categoryId: "cat_gifts_received" });
    });
    it("a type the person chose wins, and the reading's category of the other kind is dropped", () => {
      expect(draftFromCapture(credit, "alert", { type: "EXPENSE" }, new Date(), kindOf)).toMatchObject({ type: "EXPENSE", categoryId: null });
      // even before the categories list has arrived: the reader's category is of the reader's type
      expect(draftFromCapture(credit, "alert", { type: "EXPENSE" })).toMatchObject({ type: "EXPENSE", categoryId: null });
    });
    it("a category the person chose brings its own type", () => {
      expect(draftFromCapture(credit, "alert", { categoryId: "cat_transport" }, new Date(), kindOf)).toMatchObject({ type: "EXPENSE", categoryId: "cat_transport" });
    });
    it("a chosen category of the other kind than a chosen type is dropped", () => {
      expect(draftFromCapture(credit, "alert", { type: "INCOME", categoryId: "cat_food" }, new Date(), kindOf)).toMatchObject({ type: "INCOME", categoryId: null });
    });
    it("fitCategory: the last check before saving", () => {
      expect(fitCategory({ type: "EXPENSE" as const, categoryId: "cat_gifts_received" }, kindOf).categoryId).toBeNull();
      expect(fitCategory({ type: "INCOME" as const, categoryId: "cat_gifts_received" }, kindOf).categoryId).toBe("cat_gifts_received");
      expect(fitCategory({ type: "EXPENSE" as const, categoryId: "cat_unknown" }, kindOf).categoryId).toBe("cat_unknown"); // unknown: the diary checks again
    });
  });
});

describe("when the Confirm Card shows (SPEC 13.1 item 6)", () => {
  it("a confident typed entry saves at once", () => {
    expect(needsCard(capture(), "type", 450000)).toBe(false);
  });
  it("anything unsure, a debt, no amount, or a different amount shows the card", () => {
    expect(needsCard(capture({ level: "medium" }), "type", 450000)).toBe(true);
    expect(needsCard(capture({ reasons: ["Is this today?"] }), "type", 450000)).toBe(true);
    expect(needsCard(capture({ canSave: false, amountKobo: null }), "type", 450000)).toBe(true);
    expect(needsCard(capture({ amountKobo: 45000 }), "type", 450000)).toBe(true);
    expect(needsCard(capture({}, { debtHint: { intent: "owe", person: { name: "Ada", amountKobo: 1 } } as never }), "type", 450000)).toBe(true);
  });
  it("a pasted message always shows the card", () => {
    expect(needsCard(capture(), "paste", null)).toBe(true);
  });
});

describe("the last channel used", () => {
  const known = [{ id: "acc-opay" }, { id: "acc-cash" }];
  it("fills an empty channel and marks it to check", () => {
    expect(withLastAccount(blankDraft(), "acc-opay", known)).toMatchObject({ accountId: "acc-opay", accountGuessed: true });
  });
  it("never replaces a channel the words named, nor uses one that is gone", () => {
    expect(withLastAccount({ ...blankDraft(), accountId: "acc-cash" }, "acc-opay", known)).toMatchObject({ accountId: "acc-cash", accountGuessed: false });
    expect(withLastAccount(blankDraft(), "acc-old", known).accountId).toBeNull();
  });
});

describe("when", () => {
  const now = new Date(2026, 11, 26, 9, 30);
  it("today, yesterday or a day", () => {
    expect(whenFromIso(new Date(2026, 11, 26, 7).toISOString(), now)).toBe("today");
    expect(whenFromIso(new Date(2026, 11, 25, 7).toISOString(), now)).toBe("yesterday");
    expect(whenFromIso(new Date(2026, 11, 20, 7).toISOString(), now)).toBe("2026-12-20");
  });
  it("saves at the time of day it is now, never in the future", () => {
    expect(isoFromWhen("today", now)).toBe(now.toISOString());
    expect(new Date(isoFromWhen("yesterday", now)).getDate()).toBe(25);
    expect(isoFromWhen("2026-12-30", now)).toBe(now.toISOString());
  });
});

describe("categories", () => {
  const list = [
    { id: "cat_food", name: "Food", kind: "EXPENSE" as const, parentId: null },
    { id: "cat_transport", name: "Transport", kind: "EXPENSE" as const, parentId: null },
    { id: "cat_transport_bus", name: "Bus", kind: "EXPENSE" as const, parentId: "cat_transport" },
    { id: "cat_salary_wages", name: "Salary", kind: "INCOME" as const, parentId: null },
  ];
  it("most used first, then the main ones, only of the right kind, deleted entries left out", () => {
    const entries = [
      { categoryId: "cat_transport_bus", type: "EXPENSE" as const, deleted: false },
      { categoryId: "cat_transport_bus", type: "EXPENSE" as const, deleted: false },
      { categoryId: "cat_food", type: "EXPENSE" as const, deleted: true },
    ];
    expect(suggestedCategories(entries, list, "EXPENSE").map((c) => c.id)).toEqual(["cat_transport_bus", "cat_food", "cat_transport"]);
    expect(suggestedCategories(entries, list, "INCOME").map((c) => c.id)).toEqual(["cat_salary_wages"]);
  });
  it("switching Spent/Received keeps a category only if it fits", () => {
    const kindOf = (id: string) => list.find((c) => c.id === id)?.kind;
    expect(withType({ ...blankDraft(), categoryId: "cat_food" }, "INCOME", kindOf).categoryId).toBeNull();
    expect(withType({ ...blankDraft(), categoryId: "cat_food" }, "EXPENSE", kindOf).categoryId).toBe("cat_food");
  });
});

describe("the name in the save toast", () => {
  it("uses the person's words, then the category", () => {
    expect(savedName("rice", "Food", "Spent")).toBe("Rice");
    expect(savedName("", "Food", "Spent")).toBe("Food");
    expect(savedName("  ", null, "Spent")).toBe("Spent");
    expect(savedName("a very long note about the market today", null, "Spent")).toBe("A very long note about…");
  });
});
