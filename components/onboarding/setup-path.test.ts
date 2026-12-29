// Mirrors the web's app/app/_lib/onboarding-path.test.ts, plus the phone's step counter and routes.
import { nextScreen, ONBOARDING_ROUTES, resumeAt, SETTING_UP_ROUTE, setupScreens, stepOf } from "./setup-path";

describe("the setup screens", () => {
  it("My spending is the four screens, and so is someone never asked", () => {
    for (const use of ["PERSONAL", null, undefined] as const) expect(setupScreens(use)).toEqual(["name", "income", "channels", "first"]);
  });
  it("My business is four screens (B3): where sales and costs go, and no question about personal money", () => expect(setupScreens("BUSINESS")).toEqual(["name", "business", "places", "sale"]));
  it("Both is four: the business, then their own money on one screen", () => expect(setupScreens("BOTH")).toEqual(["name", "business", "money", "sale"]));
  it("no path has more than four", () => {
    for (const use of ["PERSONAL", "BUSINESS", "BOTH"] as const) expect(setupScreens(use).length).toBeLessThanOrEqual(4);
  });
  it("every screen has a route inside app/onboarding (the only routes the gate offers during setup)", () => {
    for (const route of [...Object.values(ONBOARDING_ROUTES), SETTING_UP_ROUTE]) expect(route).toMatch(/^\/onboarding(\/|$)/);
  });
  it("Setting up is shown, not counted: the personal path still reads of 4 and the first spend follows channels", () => {
    expect(setupScreens("PERSONAL")).not.toContain("setting-up");
    expect(nextScreen("channels", "PERSONAL")).toBe("first");
  });
});

describe("the step counter (SPEC 13.1 item 2, recommended: count every screen on the path)", () => {
  it("reads 1 of 4 on the personal path, as drawn", () => {
    expect(stepOf("name", "PERSONAL")).toEqual({ step: 1, total: 4 });
    expect(stepOf("channels", "PERSONAL")).toEqual({ step: 3, total: 4 });
  });
  it("changes with the path", () => {
    expect(stepOf("name", "BUSINESS")).toEqual({ step: 1, total: 4 });
    expect(stepOf("places", "BUSINESS")).toEqual({ step: 3, total: 4 });
    expect(stepOf("money", "BOTH")).toEqual({ step: 3, total: 4 });
  });
});

describe("the next screen", () => {
  it("follows the path, and ends after the last", () => {
    expect(nextScreen("name", "PERSONAL")).toBe("income");
    expect(nextScreen("name", "BUSINESS")).toBe("business");
    expect(nextScreen("business", "BOTH")).toBe("money");
    expect(nextScreen("business", "BUSINESS")).toBe("places");
    expect(nextScreen("places", "BUSINESS")).toBe("sale");
    expect(nextScreen("money", "BOTH")).toBe("sale");
    expect(nextScreen("first", "PERSONAL")).toBeNull();
    expect(nextScreen("income", "BUSINESS")).toBeNull(); // not on that path
  });
});

describe("coming back to finish", () => {
  it("starts at the beginning when nothing was chosen, or for My spending", () => {
    expect(resumeAt({ useFor: null, hasBusiness: false })).toEqual({ step: 1, stamp: false });
    expect(resumeAt({ useFor: "PERSONAL", hasBusiness: true })).toEqual({ step: 1, stamp: false });
  });
  it("asks for the business when it was not made yet", () => {
    expect(resumeAt({ useFor: "BOTH", hasBusiness: false })).toEqual({ step: 2, stamp: false });
    expect(resumeAt({ useFor: "BUSINESS", hasBusiness: false })).toEqual({ step: 2, stamp: false });
  });
  it("Both with a business carries on to their own money", () => expect(resumeAt({ useFor: "BOTH", hasBusiness: true })).toEqual({ step: 3, stamp: false }));
  it("business only with a business is finished: mark it and carry on to where sales go", () => {
    expect(resumeAt({ useFor: "BUSINESS", hasBusiness: true })).toEqual({ step: 3, stamp: true });
    expect(setupScreens("BUSINESS")[2]).toBe("places");
  });
});
