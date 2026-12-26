import { KEYPAD_K_MULTIPLIER } from "@/components/ui/pending-decisions";

import { digitsToKobo, koboToDigits, pressKey, type KeypadKey } from "./keypad";

const type = (keys: KeypadKey[], from = "") => keys.reduce(pressKey, from);

describe("amount keypad maths (SPEC 13.1 item 8)", () => {
  it("types whole naira and turns it into integer kobo through lib/money", () => {
    expect(type(["4", "5", "0", "0"])).toBe("4500");
    expect(digitsToKobo("4500")).toBe(450000);
    expect(Number.isInteger(digitsToKobo("4500"))).toBe(true);
  });

  it("'k' multiplies by a thousand", () => {
    expect(KEYPAD_K_MULTIPLIER).toBe(1000);
    expect(digitsToKobo(type(["4", "k"]))).toBe(400000);
    expect(type(["1", "2", "k"])).toBe("12000");
    expect(type(["k"])).toBe("");
  });

  it("'000' adds three zeros, and nothing starts with a zero", () => {
    expect(type(["5", "000"])).toBe("5000");
    expect(type(["0", "000", "0"])).toBe("");
    expect(type(["0", "7"])).toBe("7");
  });

  it("backspace removes the last digit, and is safe when empty", () => {
    expect(type(["4", "5", "back"])).toBe("4");
    expect(type(["back", "back"])).toBe("");
    expect(type(["1", "k", "back"])).toBe("100");
  });

  it("never goes past the largest amount PennyPlan keeps (a key that would is ignored)", () => {
    const big = type(["2", "0", "0", "0", "0", "0", "0", "0"]); // ₦20,000,000
    expect(digitsToKobo(big)).toBe(2_000_000_000);
    expect(pressKey(big, "1")).toBe(big);
    expect(pressKey(big, "k")).toBe(big);
    expect(pressKey("99", "k")).toBe("99000");
    expect(pressKey("99000", "k")).toBe("99000");
    // however many keys are pressed, the result is always a whole number of kobo
    let d = "";
    for (const k of ["9", "9", "9", "9", "9", "9", "9", "9", "9", "k", "000"] as KeypadKey[]) d = pressKey(d, k);
    const kobo = digitsToKobo(d)!;
    expect(Number.isSafeInteger(kobo)).toBe(true);
    expect(kobo).toBeLessThanOrEqual(2_000_000_000);
  });

  it("nothing typed is no amount (null), never zero or NaN", () => {
    expect(digitsToKobo("")).toBeNull();
  });

  it("starts from a saved amount in whole naira", () => {
    expect(koboToDigits(450000)).toBe("4500");
    expect(koboToDigits(125050)).toBe("1250");
    expect(koboToDigits(null)).toBe("");
    expect(koboToDigits(0)).toBe("");
  });
});
