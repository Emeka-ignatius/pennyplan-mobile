import { phraseMatches } from "@/lib/queries/account";

import { ApiProblem } from "@/lib/query/api-problem";

import { appLang, clockLabel, initials, nameTaken, presetsLeft, pushTestLine, QUIET_TIMES, REMINDER_TIMES, reminderTimeOk, remindersOn, sharedQuiet, splitPrefs, validQuiet, withChannel, withCurrent } from "./settings-logic";

describe("the person", () => {
  it("initials come from the name, else the email", () => {
    expect(initials("Ada Okafor", "ada@x.com")).toBe("AO");
    expect(initials("  ada  ", null)).toBe("A");
    expect(initials(null, "bisi@x.com")).toBe("B");
    expect(initials(null, null)).toBe("?");
  });

  it("every language the web offers is kept; anything else reads English", () => {
    for (const code of ["EN", "PCM", "YO", "IG", "HA"]) expect(appLang(code)).toBe(code);
    expect(appLang("FR")).toBe("EN");
    expect(appLang(undefined)).toBe("EN");
  });
});

describe("reminders", () => {
  it("turning one channel on or off leaves the others exactly as they were (push is M9's)", () => {
    expect(withChannel(["PUSH", "EMAIL"], "EMAIL", false)).toEqual(["PUSH"]);
    expect(withChannel(["PUSH"], "WHATSAPP", true)).toEqual(["PUSH", "WHATSAPP"]);
    expect(withChannel(["PUSH", "EMAIL"], "EMAIL", true)).toEqual(["PUSH", "EMAIL"]);
  });

  it("quiet hours need two different clock times, and may run past midnight", () => {
    expect(validQuiet({ start: "22:00", end: "06:00" })).toBe(true);
    expect(validQuiet({ start: "06:00", end: "06:00" })).toBe(false);
    expect(validQuiet({ start: "6pm", end: "06:00" })).toBe(false);
  });

  it("the daily reminder is only offered between 8am and 9pm, as the server allows", () => {
    expect(REMINDER_TIMES[0]).toBe("08:00");
    expect(REMINDER_TIMES[REMINDER_TIMES.length - 1]).toBe("21:00");
    expect(REMINDER_TIMES.every(reminderTimeOk)).toBe(true);
    expect(reminderTimeOk("07:59")).toBe(false);
    expect(reminderTimeOk("21:01")).toBe(false);
    expect(QUIET_TIMES).toHaveLength(24);
  });

  it("a time saved on the web that the chips lack is still offered, so looking never loses it", () => {
    expect(withCurrent(["19:00", "20:00"], "19:30")).toEqual(["19:00", "19:30", "20:00"]);
    expect(withCurrent(["19:00"], "19:00")).toEqual(["19:00"]);
    expect(withCurrent(["19:00"], null)).toEqual(["19:00"]);
  });

  it("clock times read as the artboard writes them", () => {
    expect(clockLabel("20:00")).toBe("8:00 pm");
    expect(clockLabel("06:30")).toBe("6:30 am");
    expect(clockLabel("00:00")).toBe("12:00 am");
    expect(clockLabel("12:00")).toBe("12:00 pm");
  });

  it("one quiet window for all kinds: shown only when every kind agrees", () => {
    const q = { start: "22:00", end: "06:00" };
    expect(sharedQuiet([{ quietHours: q }, { quietHours: { ...q } }])).toEqual(q);
    expect(sharedQuiet([{ quietHours: q }, { quietHours: null }])).toBeNull();
    expect(sharedQuiet([])).toBeNull();
  });

  it("counts what is on, and puts the daily reminder first", () => {
    expect(remindersOn([{ enabled: true }, { enabled: false }, { enabled: true }])).toEqual({ on: 2, of: 3 });
    const { daily, more } = splitPrefs([{ type: "WEEKLY_DIGEST" as const }, { type: "DAILY_REMINDER" as const }, { type: "DEBT_DUE" as const }]);
    expect(daily?.type).toBe("DAILY_REMINDER");
    expect(more.map((p) => p.type)).toEqual(["WEEKLY_DIGEST", "DEBT_DUE"]);
  });
});

describe("where money lives", () => {
  it("a name already used is taken, whatever the capitals or spaces", () => {
    const list = [{ id: "a", name: "OPay" }];
    expect(nameTaken(list, " opay ")).toBe(true);
    expect(nameTaken(list, "opay", "a")).toBe(false);
    expect(nameTaken(list, "Kuda")).toBe(false);
    expect(nameTaken(list, "  ")).toBe(false);
  });

  it("offers only the presets not added yet", () => {
    const left = presetsLeft([{ name: "cash" }, { name: "OPay" }]).map((p) => p.name);
    expect(left).not.toContain("Cash");
    expect(left).not.toContain("OPay");
    expect(left).toContain("PalmPay");
  });
});

describe("the delete phrase", () => {
  it("must be typed exactly (spaces at the ends forgiven)", () => {
    expect(phraseMatches("DELETE MY ACCOUNT")).toBe(true);
    expect(phraseMatches("  DELETE MY ACCOUNT ")).toBe(true);
    expect(phraseMatches("delete my account")).toBe(false);
    expect(phraseMatches("DELETE MY")).toBe(false);
    expect(phraseMatches("")).toBe(false);
  });
});

describe("the test notification's line", () => {
  const r = (app: "sent" | "no_phone" | "not_set_up" | "gone" | "failed") => ({ result: { push: "sent" as const, email: "failed" as const, phones: 1, app, appDevices: 1 } });
  it("follows this phone's (the app's) result only, never the browser push or the email", () => {
    expect(pushTestLine(r("sent"))).toBe("testSent");
    expect(pushTestLine(r("no_phone"))).toBe("testNoPhone");
    expect(pushTestLine(r("not_set_up"))).toBe("testNotSetUp");
    expect(pushTestLine(r("gone"))).toBe("testGone");
    expect(pushTestLine(r("failed"))).toBe("testCouldNotSend");
  });
  it("no signal, sent a moment ago (429), anything else", () => {
    expect(pushTestLine({ problem: new ApiProblem({ status: 0, offline: true }) })).toBe("testOffline");
    expect(pushTestLine({ problem: new ApiProblem({ status: 429 }) })).toBe("testTooSoon");
    expect(pushTestLine({ problem: new ApiProblem({ status: 500 }) })).toBe("testCouldNotSend");
    expect(pushTestLine({ problem: null })).toBe("testCouldNotSend");
  });
});
