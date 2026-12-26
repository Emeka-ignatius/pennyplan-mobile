import { entryTime, entryTitle } from "./entry-words";
import { __resetSavedStore, lastSave, noteRemoved, noteSaved, noteSynced, notYetCounted } from "./saved-store";

const fallback = { spent: "Spent", received: "Received" };
const e = (over: Partial<{ type: "EXPENSE" | "INCOME"; categoryId: string | null; note: string | null; counterparty: string | null }> = {}) => ({ type: "EXPENSE" as const, categoryId: "cat_food", note: "rice", counterparty: null, ...over });

describe("how an entry is named (the web's rule)", () => {
  it("a specific category leads, with the note beneath", () => {
    expect(entryTitle(e(), "Food", fallback)).toEqual({ title: "Food", detail: "rice" });
  });
  it("a plain Other lets the person's words lead", () => {
    expect(entryTitle(e({ categoryId: "cat_other_expense" }), "Other", fallback)).toEqual({ title: "rice", detail: "Other" });
    expect(entryTitle(e({ categoryId: null, note: null }), null, fallback)).toEqual({ title: "Spent", detail: null });
    expect(entryTitle(e({ type: "INCOME", categoryId: null, note: null, counterparty: "Ada" }), null, fallback)).toEqual({ title: "Ada", detail: null });
  });
  it("says 'Just now' for an entry made under a minute ago", () => {
    const now = new Date("2026-12-26T09:41:00.000Z");
    expect(entryTime("2026-12-26T09:40:30.000Z", "Just now", now)).toBe("Just now");
    expect(entryTime("2026-12-26T08:40:00.000Z", "Just now", now)).not.toBe("Just now");
  });
});

describe("what Home still takes off the server's safe-to-spend figure", () => {
  beforeEach(() => __resetSavedStore());
  const row = (id: string, over: Partial<{ synced: boolean; deleted: boolean; type: "EXPENSE" | "INCOME"; amountKobo: number }> = {}) => ({ id, type: "EXPENSE" as const, amountKobo: 450000, synced: false, deleted: false, ...over });

  it("a spend saved here and not sent yet", () => {
    noteSaved({ id: "a", amountKobo: 450000, type: "EXPENSE", name: "x", captureId: null }, 10_000);
    expect(notYetCounted([row("a")], 0)).toBe(450000);
  });

  it("not income, not a deleted one, not one saved elsewhere", () => {
    noteSaved({ id: "a", amountKobo: 450000, type: "INCOME", name: "x", captureId: null }, 10_000);
    noteSaved({ id: "b", amountKobo: 30000, type: "EXPENSE", name: "x", captureId: null }, 10_000);
    expect(notYetCounted([row("a", { type: "INCOME" }), row("b", { deleted: true }), row("c")], 0)).toBe(0);
  });

  it("a sent one counts only until the server's numbers are newer than the send", () => {
    noteSaved({ id: "a", amountKobo: 450000, type: "EXPENSE", name: "x", captureId: null }, 10_000);
    noteSynced("a", 1_000);
    expect(notYetCounted([row("a", { synced: true })], 500)).toBe(450000);
    expect(notYetCounted([row("a", { synced: true })], 2_000)).toBe(0);
  });

  it("Undo removes it and its 'Was …' line", () => {
    noteSaved({ id: "a", amountKobo: 450000, type: "EXPENSE", name: "x", captureId: null }, 10_000, 0);
    expect(lastSave(5_000)).toBe("a");
    expect(lastSave(11_000)).toBeNull();
    noteRemoved("a");
    expect(lastSave(5_000)).toBeNull();
    expect(notYetCounted([row("a")], 0)).toBe(0);
  });
});
