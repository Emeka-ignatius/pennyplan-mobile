import { BLAME, JARGON } from "@/lib/messages/rules";

import { refusedReason } from "./refused";

const WRONG_KIND = { errorCode: "BAD_REQUEST", errorDetails: ["categoryId: this is an income category, but the entry is an expense"] };

describe("the refused reason, in our own words", () => {
  it("the owner's case says what to do: pick a spending category, or switch to money received", () => {
    expect(refusedReason(WRONG_KIND, "EN")).toBe("Pick a category for spending, or switch this entry to money received.");
  });

  it.each([
    WRONG_KIND,
    { errorCode: "BAD_REQUEST", errorDetails: ["accountId: unknown account"] },
    { errorCode: "BAD_REQUEST", errorDetails: [] },
    { errorCode: "NOT_FOUND", errorDetails: [] },
    { errorCode: "VALIDATION", errorDetails: ["something the server said"] },
    { errorCode: null, errorDetails: [] },
  ])("never shows the server's words, codes or blame (%j)", (item) => {
    for (const lang of ["EN", "PCM"] as const) {
      const words = refusedReason(item, lang);
      expect(words).not.toMatch(JARGON);
      expect(words).not.toMatch(BLAME);
      expect(words).not.toMatch(/categoryId|accountId|BAD_REQUEST|NOT_FOUND|VALIDATION|server said/);
    }
  });
});
