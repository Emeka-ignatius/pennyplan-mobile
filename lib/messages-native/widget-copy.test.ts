import { BLAME, JARGON } from "@/lib/messages/rules";

import { shareCopy } from "./share-copy";
import { widgetCopy } from "./widget-copy";

const lines = (o: object): string[] => Object.values(o).map((v) => (typeof v === "function" ? (v as (t: string) => string)("9:40 am") : v));

describe.each(["EN", "PCM"] as const)("widget and share words (%s)", (lang) => {
  it("never carry an amount or a name (the widget sits on the home screen)", () => {
    for (const s of lines(widgetCopy(lang))) {
      expect(s.replace("9:40 am", "")).not.toMatch(/₦|naira|%|\d/i);
      expect(s).not.toMatch(/Ada|Obi|\{|\$/);
    }
  });

  it("never show technical words or blame", () => {
    for (const s of [...lines(widgetCopy(lang)), ...lines(shareCopy(lang))]) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("have every line in both languages, none empty", () => {
    expect(Object.keys(widgetCopy(lang)).sort()).toEqual(Object.keys(widgetCopy("EN")).sort());
    expect(Object.keys(shareCopy(lang)).sort()).toEqual(Object.keys(shareCopy("EN")).sort());
    for (const s of [...lines(widgetCopy(lang)), ...lines(shareCopy(lang))]) expect(s.trim()).not.toBe("");
  });
});
