import { businessNavTarget } from "./business-tabs";

describe("where the business bottom bar goes (owner, 29 Dec 2026)", () => {
  it("Report opens the business report; Personal goes to the personal Home, like the header switch", () => {
    expect(businessNavTarget("report")).toBe("/business/report");
    expect(businessNavTarget("personal")).toBe("/home");
  });
  it("Home, Activity and Settings stay on the business side", () => {
    expect(businessNavTarget("home")).toBe("/business");
    expect(businessNavTarget("activity")).toBe("/business/activity");
    expect(businessNavTarget("settings")).toBe("/business/settings");
  });
});
