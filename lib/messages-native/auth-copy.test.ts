import { BLAME, JARGON } from "@/lib/messages/rules";

import { authCopy } from "./auth-copy";

// Each function line is tried with a count and with words (an email, a screen name).
const lines = (lang: "EN" | "PCM") =>
  Object.values(authCopy(lang)).flatMap((v) => (typeof v === "function" ? [1, 3, "ada@example.com"].map((x) => (v as (a: unknown) => string)(x)) : [v as string]));

describe.each(["EN", "PCM"] as const)("mobile-only sign-in words (%s)", (lang) => {
  it("never shows technical words or blames", () => {
    for (const s of lines(lang)) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(BLAME);
    }
  });

  it("has every line in both languages", () => {
    expect(Object.keys(authCopy(lang)).sort()).toEqual(Object.keys(authCopy("EN")).sort());
  });
});

it("counts unsent changes in plain words", () => {
  expect(authCopy("EN").signOutUnsentBody(1)).toBe("1 change hasn't reached your account yet. It stays safe on this phone and sends when you sign in again.");
  expect(authCopy("EN").signOutUnsentBody(3)).toContain("3 changes haven't");
});
