// The app's languages (owner decision 29 Dec 2026): exactly what the web's picker offers, and the web's rule per line — the line
// in the language when the web's file has it reviewed and not stale, English otherwise. Never a draft, a key or a blank.
import { LANGUAGES } from "@/lib/i18n/languages";
import en from "@/lib/i18n/locales/en.areas.json";
import ha from "@/lib/i18n/locales/ha.json";
import ig from "@/lib/i18n/locales/ig.json";
import pcm from "@/lib/i18n/locales/pcm.json";
import yo from "@/lib/i18n/locales/yo.json";
import type { Area } from "@/lib/i18n/copy";
import { hashOf } from "@/lib/i18n/text";
import { activityCopy } from "@/lib/messages-native/activity-copy";
import { addCopy } from "@/lib/messages-native/add-copy";
import { authCopy } from "@/lib/messages-native/auth-copy";
import { budgetsCopy } from "@/lib/messages-native/budgets-copy";
import { businessNativeCopy, businessWords, statementWords } from "@/lib/messages-native/business-copy";
import { captureCopy } from "@/lib/messages-native/capture-copy";
import { debtsNativeCopy, debtWords } from "@/lib/messages-native/debts-copy";
import { homeNativeCopy } from "@/lib/messages-native/home-copy";
import { insightsCopy } from "@/lib/messages-native/insights-copy";
import { phoneCopy } from "@/lib/messages-native/phone-copy";
import { pushCopy } from "@/lib/messages-native/push-copy";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { shareCopy } from "@/lib/messages-native/share-copy";
import { splashCopy } from "@/lib/messages-native/splash-copy";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { widgetCopy } from "@/lib/messages-native/widget-copy";
import { businessCopy } from "@/lib/messages/business-copy";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { debtsCopy } from "@/lib/messages/debts-copy";
import { friendlyError as webFriendlyError } from "@/lib/messages/messages";
import { settingsCopyEnglish } from "@/lib/messages/settings-copy";

import { isBeta, langOf, nativeNameOf, pickerLanguages, type Lang } from "./index";
import { friendlyError, kindWords } from "./messages";
import { businessArea, debtsArea, homeArea, homeCopy, inLanguage, onboardingArea, onboardingWords, settingsArea, settingsCopy, statementArea, tourArea } from "./words";

type Line = { v: string; s?: string; src?: string };
const FILES: Record<Exclude<Lang, "EN">, Record<string, Line>> = { PCM: pcm, YO: yo, IG: ig, HA: ha };
const ENGLISH = en as Record<string, Line>;
const OTHERS = ["PCM", "YO", "IG", "HA"] as const;
const AREAS = [homeArea, settingsArea, onboardingArea, tourArea, businessArea, debtsArea, statementArea] as unknown as Area<object>[];

/** Written here from the spec, not from the code under test: a reviewed line whose English has not changed shows; nothing else does. */
const expected = (lang: Exclude<Lang, "EN">, key: string): string => {
  const line = FILES[lang][key];
  const english = ENGLISH[key].v;
  const fit = line && line.v.trim() && (line.s === "reviewed" || (line.s === "community" && !/[0-9₦]/.test(english))) && (!line.src || line.src === hashOf(english));
  return fit ? line.v : english;
};

/** Every plain string of a copy object, by its path. */
function strings(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, path ? `${path}.${i}` : String(i)));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  return [];
}

describe("the picker: the web's list", () => {
  it("offers the web's languages, in its order, each in its own name, with the web's beta marking", () => {
    expect(pickerLanguages().map((l) => l.code)).toEqual(LANGUAGES.filter((l) => l.status === "live" || l.status === "beta").map((l) => l.code));
    expect(pickerLanguages().map((l) => l.code)).toEqual(["EN", "PCM", "IG", "YO", "HA"]);
    expect(pickerLanguages().map((l) => nativeNameOf(l.code))).toEqual(["English", "Pidgin", "Igbo", "Yorùbá", "Hausa"]);
    expect(pickerLanguages().filter((l) => isBeta(l.code)).map((l) => l.code)).toEqual(["PCM", "IG", "YO", "HA"]);
  });

  it("reads what the API stored as is (the same value the app sends); anything else is English", () => {
    for (const code of ["EN", "PCM", "YO", "IG", "HA"]) expect(langOf(code)).toBe(code);
    for (const other of ["yo", "FR", "", null, undefined, 3]) expect(langOf(other)).toBe("EN");
  });
});

describe.each(OTHERS)("the web's words in %s", (lang) => {
  it("every plain line is the reviewed line when there is one, English otherwise", () => {
    let shown = 0;
    for (const area of AREAS) {
      for (const [path, value] of strings(inLanguage(area, lang))) {
        const key = `${area.name}.${path}`;
        if (!ENGLISH[key]) continue; // skipped on purpose by the area (sample phrases): left exactly as the English
        expect([key, value]).toEqual([key, expected(lang, key)]);
        if (value !== ENGLISH[key].v) shown++;
      }
    }
    expect(shown).toBeGreaterThan(0);
  });

  it("never shows a draft, a key or a blank", () => {
    for (const area of AREAS) {
      for (const [path, value] of strings(inLanguage(area, lang))) {
        const key = `${area.name}.${path}`;
        expect(value.trim()).not.toBe("");
        expect(value).not.toMatch(/^(home|settings|onboarding|tour|business|debts|statement)\.[\w.]+$/);
        const line = FILES[lang][key];
        if (line && line.s === "draft" && line.v !== ENGLISH[key]?.v) expect(value).not.toBe(line.v);
      }
    }
  });

  it("lines with blanks fill them in, in the language when reviewed (Hello, Ada)", () => {
    const hello = FILES[lang]["home.hello"];
    expect(homeCopy(lang).hello("Ada Obi")).toBe((hello?.s === "reviewed" ? hello.v : "Hello, {name}").replace("{name}", "Ada"));
    expect(homeCopy(lang).hello(null)).not.toMatch(/[{}]/);
    expect(homeCopy(lang).needLook(2)).not.toMatch(/[{}]/);
  });

  it("each function keeps the English one's number of arguments", () => {
    expect(homeCopy(lang).hello.length).toBe(homeCopyEnglish.hello.length);
    expect(settingsCopy(lang).rowChannelsHint.length).toBe(settingsCopyEnglish.rowChannelsHint.length);
  });
});

describe("Yoruba, concretely (what a Yoruba reader sees on Home)", () => {
  it("a reviewed line is Yoruba; a draft line is English", () => {
    expect((yo as Record<string, Line>)["home.navAdd"].s).toBe("reviewed");
    expect(homeCopy("YO").navAdd).toBe((yo as Record<string, Line>)["home.navAdd"].v);
    expect((yo as Record<string, Line>)["home.setLimit"].s).toBe("draft");
    expect(homeCopy("YO").setLimit).toBe(homeCopyEnglish.setLimit);
  });

  it("Settings has no reviewed Yoruba yet, so it is all English", () => {
    expect(strings(settingsCopy("YO"))).toEqual(strings(settingsCopyEnglish));
  });
});

describe("mobile-only words (lib/messages-native): English and Pidgin only", () => {
  const sources: [string, (l: Lang) => unknown][] = [
    ["activity", activityCopy],
    ["add", addCopy],
    ["auth", authCopy],
    ["budgets", budgetsCopy],
    ["businessNative", businessNativeCopy],
    ["capture", captureCopy],
    ["debtsNative", debtsNativeCopy],
    ["homeNative", homeNativeCopy],
    ["insights", insightsCopy],
    ["phone", phoneCopy],
    ["push", pushCopy],
    ["settingsNative", settingsNativeCopy],
    ["share", shareCopy],
    ["splash", splashCopy],
    ["ui", uiCopy],
    ["widget", widgetCopy],
  ];
  it.each(["YO", "IG", "HA"] as const)("%s reads every one of them in English (nothing unreviewed is written for it)", (lang) => {
    for (const [name, words] of sources) expect([name, words(lang)]).toEqual([name, words("EN")]);
  });

  it.each(["YO", "IG", "HA"] as const)("%s: problem messages are English (the web has not moved them onto its language files yet)", (lang) => {
    const offline = { offline: true };
    expect(friendlyError(offline, lang)).toEqual(webFriendlyError(offline, "EN"));
    expect(kindWords("micBlocked", lang)).toEqual(kindWords("micBlocked", "EN"));
    expect(friendlyError(offline, "PCM")).toEqual(webFriendlyError(offline, "PCM"));
  });
});

describe("business, statement and debts: the web's lines, with Pidgin's mobile first pass laid under them", () => {
  it("Pidgin keeps its first pass where the web has no Pidgin line", () => {
    expect(businessWords("PCM").rowTitle).toBe("I dey run business");
    expect(debtWords("PCM").title).toBe("Wetin I dey owe");
    expect(debtWords("PCM").problems.name).toBe("Write who you dey owe, 2 to 40 letters.");
    expect(debtWords("PCM").payAll("₦300")).toBe(debtsCopy.payAll("₦300")); // not given a first pass: English
    expect(statementWords("PCM").thisWeek).toBe("This week");
  });

  it.each(["YO", "IG", "HA"] as const)("%s gets the web's reviewed lines only, never the Pidgin first pass", (lang) => {
    expect(strings(businessWords(lang))).toEqual(strings(inLanguage(businessArea, lang)));
    expect(strings(debtWords(lang))).toEqual(strings(inLanguage(debtsArea, lang)));
    expect(businessWords(lang).rowTitle).toBe(businessCopy.rowTitle);
    expect(debtWords(lang).title).toBe(debtsCopy.title);
  });

  it("English is the web's English, untouched", () => {
    expect(businessWords("EN")).toBe(businessCopy);
    expect(debtWords("EN")).toBe(debtsCopy);
    expect(homeCopy("EN")).toBe(homeCopyEnglish);
    expect(onboardingWords("EN")).toBe(onboardingArea.source);
  });
});
