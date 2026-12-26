import { BLAME, JARGON } from "@/lib/messages/rules";

import { addCopy } from "./add-copy";
import { homeNativeCopy } from "./home-copy";

type Book = Record<string, unknown>;
const lines = (book: Book) =>
  Object.values(book).flatMap((v) => (typeof v === "function" ? [(v as (a: unknown, b: unknown) => string)("2", "₦300")] : [v as string]));

describe.each([
  ["home", homeNativeCopy],
  ["add", addCopy],
] as const)("mobile-only %s words", (_name, book) => {
  it.each(["EN", "PCM"] as const)("never show technical words or blame (%s)", (lang) => {
    for (const s of lines(book(lang) as unknown as Book)) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("has every line in both languages", () => {
    expect(Object.keys(book("PCM")).sort()).toEqual(Object.keys(book("EN")).sort());
  });
});

describe("the save toasts", () => {
  it("say what was saved and where, calmly", () => {
    expect(homeNativeCopy("EN").savedOnPhoneToast("Rice", "₦4,500")).toBe("Rice ₦4,500 saved on your phone");
    expect(homeNativeCopy("EN").savedToast("Rice", "₦4,500")).toBe("Rice ₦4,500 saved");
  });
});
