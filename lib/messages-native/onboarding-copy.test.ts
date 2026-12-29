import { onboardingCopy } from "@/lib/messages/onboarding-copy";
import { BLAME, JARGON } from "@/lib/messages/rules";

import { langOf, onboardingText } from "./onboarding-copy";

// Every line. Each function is tried with its own kind of argument: a count ("2 of 4"), a list of places, or a name and no name.
const ARGS: Record<string, unknown[][]> = {
  stepOf: [[2, 4]],
  picked: [[[]], [["OPay", "Cash"]], [["a", "b", "c", "d", "e"]]],
  settingUpProgress: [[3, 4]],
  settingUpPlaces: [[[]], [["OPay"]], [["OPay", "Cash"]], [["a", "b", "c", "d", "e"]]],
};
const lines = (lang: "EN" | "PCM", source: unknown = onboardingText(lang)): string[] => {
  const out: string[] = [];
  const walk = (v: unknown, key = "") => {
    if (typeof v === "string") out.push(v);
    else if (typeof v === "function") for (const args of ARGS[key] ?? [["Ada"], [null]]) out.push(String((v as (...a: unknown[]) => unknown)(...args)));
    else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => walk(x, k));
  };
  walk(source);
  return out;
};
// What to type ("airtime 500", "sold 15000") is an example of the person's own words, not ours: "500" there is money,
// not a status code. The placeholders and anything in “quotes” are left out of the word checks.
const TYPED = new Set(["firstPlaceholder", "salePlaceholder", "costPlaceholder", "bizNamePlaceholder", "examples"]);
const ours = (lang: "EN" | "PCM") => {
  const text = onboardingText(lang) as unknown as Record<string, unknown>;
  const kept = Object.fromEntries(Object.entries(text).filter(([k]) => !TYPED.has(k)));
  return lines(lang, kept).map((s) => s.replace(/“[^”]*”/g, "“…”"));
};

const shape = (v: unknown): unknown =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]).sort()) : typeof v;

describe.each(["EN", "PCM"] as const)("setup words (%s)", (lang) => {
  it("never shows technical words or blames", () => {
    for (const s of ours(lang)) {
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

it("every language the web offers is kept; anything else reads English", () => {
  for (const code of ["EN", "PCM", "YO", "IG", "HA"]) expect(langOf(code)).toBe(code);
  expect(langOf("FR")).toBe("EN");
  expect(langOf(undefined)).toBe("EN");
});

it.each(["YO", "IG", "HA"] as const)("%s: the web's reviewed setup lines, English for the rest and for every mobile-only line, never Pidgin", (lang) => {
  const words = onboardingText(lang);
  const en = onboardingText("EN");
  const pcm = onboardingText("PCM");
  // mobile-only lines have no Yoruba, Igbo or Hausa: they read English
  for (const key of ["checkThenLog", "firstOffline", "homeTourTitle", "homeTourBody", "settingUpHint", "settingUpReady"] as const) expect(words[key]).toBe(en[key]);
  // a line that differs in Pidgin is never shown in Pidgin to a Yoruba, Igbo or Hausa reader
  for (const [key, value] of Object.entries(words)) if (typeof value === "string" && value !== en[key as keyof typeof en]) expect(value).not.toBe(pcm[key as keyof typeof pcm]);
  // the language names and samples are each language's own
  expect(words.languages).toEqual(en.languages);
});

describe("Setting up (P1-SettingUp)", () => {
  const en = onboardingText("EN");
  it("names the places picked, as people say a list", () => {
    expect(en.settingUpPlaces(["OPay"])).toBe("Adding OPay");
    expect(en.settingUpPlaces(["OPay", "Cash"])).toBe("Adding OPay and Cash");
    expect(en.settingUpPlaces(["OPay", "Access", "Cash"])).toBe("Adding OPay, Access and Cash");
    expect(en.settingUpPlaces(["OPay", "Access", "Cash", "Kuda", "UBA"])).toBe("Adding OPay, Access, Cash and 2 more");
    expect(en.settingUpPlaces([])).toMatch(/later/);
  });
  it("greets by first name, and reads well with no name", () => {
    expect(en.settingUpTitle("Ada Obi")).toBe("Getting things ready, Ada");
    expect(en.settingUpTitle("  ")).toBe("Getting things ready");
    expect(en.settingUpTitle(null)).toBe("Getting things ready");
    expect(onboardingText("PCM").settingUpTitle(null)).not.toMatch(/,\s*$/);
  });
});
