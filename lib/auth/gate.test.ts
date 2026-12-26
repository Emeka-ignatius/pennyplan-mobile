import { GATE_HOME, gateFor, type GateInput } from "./gate";

const ada = { status: "signed-in" as const, token: "t.s", userId: "user-ada", email: "ada@example.com" };
const claimed = { claim: "ok" as const, userId: "user-ada" };
const doneSetup = { incomePattern: "DAILY", onboardedAt: "2026-12-01T00:00:00.000Z" };
const base: GateInput = { session: ada, version: "ok", phone: claimed, me: doneSetup };

describe("which part of the app may show (routing guard)", () => {
  it("signed out: sign-in only", () => {
    expect(gateFor({ ...base, session: { status: "signed-out" } })).toBe("signed-out");
    expect(GATE_HOME["signed-out"]).toBe("/sign-in");
  });

  it("signed in, phone claimed, setup done: the tabs", () => {
    expect(gateFor(base)).toBe("app");
    expect(GATE_HOME.app).toBe("/home");
  });

  it("session ended: 'Please sign in'", () => {
    expect(gateFor({ ...base, session: { status: "expired", userId: "user-ada", email: null } })).toBe("expired");
    expect(GATE_HOME.expired).toBe("/session-expired");
  });

  it("update required wins over everything, signed in or not", () => {
    expect(gateFor({ ...base, version: "required" })).toBe("update-required");
    expect(gateFor({ ...base, version: "required", session: { status: "signed-out" } })).toBe("update-required");
    expect(gateFor({ ...base, version: "required", session: { status: "expired", userId: null, email: null } })).toBe("update-required");
    expect(gateFor({ ...base, version: "available" })).toBe("app");
  });

  it("still reading the session: the splash", () => {
    expect(gateFor({ ...base, session: { status: "loading" } })).toBe("loading");
    expect(GATE_HOME.loading).toBeNull();
  });

  it("token kept but GET /v1/me not answered yet: finishing", () => {
    expect(gateFor({ ...base, session: { ...ada, userId: null } })).toBe("finishing");
  });

  it("no screen reads the diary until the phone is claimed for THIS person", () => {
    expect(gateFor({ ...base, phone: { claim: "claiming", userId: "user-ada" } })).toBe("loading");
    expect(gateFor({ ...base, phone: { claim: "ok", userId: "user-bola" } })).toBe("loading"); // the last claim was someone else's
    expect(gateFor({ ...base, phone: { claim: "mismatch", userId: "user-ada" } })).toBe("phone-fallback");
  });

  it("setup unfinished (the web's rule): onboarding; unknown (offline) never blocks the diary", () => {
    expect(gateFor({ ...base, me: { incomePattern: null, onboardedAt: null } })).toBe("onboarding");
    expect(gateFor({ ...base, me: { incomePattern: "WEEKLY", onboardedAt: null } })).toBe("app");
    expect(gateFor({ ...base, me: undefined })).toBe("app");
  });
});
