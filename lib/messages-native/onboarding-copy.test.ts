import { onboardingCopy } from "@/lib/messages/onboarding-copy";
import { BLAME, JARGON } from "@/lib/messages/rules";

import { langOf, onboardingText } from "./onboarding-copy";

// Every line, with functions tried with a name, no name, and a list of channel names.
const lines = (lang: "EN" | "PCM"): string[] => {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") out.push(v);
    else if (typeof v === "function") {
      for (const arg of ["Ada", null, [], ["OPay", "Cash"], ["a", "b", "c", "d", "e"], 2]) {
        try {
          out.push(String((v as (a: unknown, b?: unknown) => unknown)(arg, 4)));
        } catch {
          // not an argument this line takes
        }
      }
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(onboardingText(lang));
  return out;
};

const shape = (v: unknown): unknown =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]).sort()) : typeof v;

describe.each(["EN", "PCM"] as const)("setup words (%s)", (lang) => {
  it("never shows technical words or blames", () => {
    for (const s of lines(lang)) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("has every line in both languages, in the same shape", () => {
    expect(shape(onboardingText(lang))).toEqual(shape(onboardingText("EN")));
  });

  it("never says PennyPlan holds or moves money", () => {
    for (const s of lines(lang)) expect(s).not.toMatch(/we (hold|keep|move|save) your money|deposit|withdraw/i);
  });
});

it("English is the web's words, unchanged, plus the mobile-only lines", () => {
  const en = onboardingText("EN");
  for (const [key, value] of Object.entries(onboardingCopy)) if (typeof value === "string") expect(en[key as keyof typeof en]).toBe(value);
  expect(en.homeTourTitle).toBe("Log your first spend.");
});

it("the typed examples and language names are never translated", () => {
  expect(onboardingText("PCM").firstPlaceholder).toBe("airtime 500");
  expect(onboardingText("PCM").languages.YO.name).toBe("Yorùbá");
});

it("Pidgin speaks Pidgin where the web has a reviewed line", () => {
  expect(onboardingText("PCM").incomeTitle("Ada")).toBe("How money dey enter, Ada?");
  expect(onboardingText("PCM").welcome(null)).toBe("You don enter");
});

it("only English and Pidgin are offered; anything else reads English", () => {
  expect(langOf("PCM")).toBe("PCM");
  expect(langOf("YO")).toBe("EN");
  expect(langOf(undefined)).toBe("EN");
});
