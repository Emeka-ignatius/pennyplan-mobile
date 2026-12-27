import { BLAME, JARGON } from "@/lib/messages/rules";

import { captureCopy } from "./capture-copy";

type Book = Record<string, unknown>;
const lines = (book: Book) => Object.values(book).flatMap((v) => (typeof v === "function" ? [(v as (a: string) => string)("bus 300")] : [v as string]));

describe("Speak, Receipt and Paste words", () => {
  it.each(["EN", "PCM"] as const)("never show technical words or blame (%s)", (lang) => {
    for (const s of lines(captureCopy(lang) as unknown as Book)) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
      expect(s.trim()).not.toBe("");
    }
  });
  it("has every line in both languages", () => {
    expect(Object.keys(captureCopy("PCM")).sort()).toEqual(Object.keys(captureCopy("EN")).sort());
  });
  it("every problem offers a way to carry on", () => {
    const en = captureCopy("EN");
    for (const s of [en.offlineRead, en.slowRead, en.micAsk, en.micOff, en.micTrouble]) expect(s).toMatch(/type it instead/i);
    for (const s of [en.cameraAsk, en.cameraOff, en.cameraTrouble]) expect(s).toMatch(/choose a photo instead/i);
  });
});
