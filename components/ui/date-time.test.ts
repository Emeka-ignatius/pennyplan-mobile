import { clampDay, clockInRange, clockOf, dateOfClock, dateOfDay, dayKey, isClock, isDay, momentOnDay, todayKey } from "./date-time";

describe("plain days and clock times", () => {
  it("a day is the phone's own calendar day, never the UTC one", () => {
    // 11:30pm on 26 Dec on this clock is still the 26th
    expect(dayKey(new Date(2026, 11, 26, 23, 30))).toBe("2026-12-26");
    expect(dayKey(new Date(2026, 11, 27, 0, 5))).toBe("2026-12-27");
    expect(dayKey(new Date(2027, 0, 3))).toBe("2027-01-03");
  });

  it("opens the dialog at noon of the day, so no shift can move it", () => {
    const d = dateOfDay("2026-12-26");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 26, 12]);
    expect(dayKey(dateOfDay("2026-03-01"))).toBe("2026-03-01");
  });

  it("knows a real day from a wrong one", () => {
    expect(isDay("2026-12-26")).toBe(true);
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("26/12/2026")).toBe(false);
    expect(isDay(null)).toBe(false);
  });

  it("today and days from it, across a month end", () => {
    const now = new Date(2026, 11, 31, 22, 0);
    expect(todayKey(0, now)).toBe("2026-12-31");
    expect(todayKey(1, now)).toBe("2027-01-01");
    expect(todayKey(-31, now)).toBe("2026-11-30");
  });

  it("brings a day back inside its limits", () => {
    expect(clampDay("2026-12-30", null, "2026-12-26")).toBe("2026-12-26");
    expect(clampDay("2026-12-01", "2026-12-26")).toBe("2026-12-26");
    expect(clampDay("2026-12-20", "2026-12-01", "2026-12-26")).toBe("2026-12-20");
  });

  it("clock times are HH:MM, 24-hour, any minute", () => {
    expect(clockOf(new Date(2026, 11, 26, 19, 30))).toBe("19:30");
    expect(clockOf(new Date(2026, 11, 26, 8, 5))).toBe("08:05");
    const d = dateOfClock("19:30", new Date(2026, 11, 26, 3));
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([26, 19, 30]);
    expect(isClock("19:30")).toBe(true);
    expect(isClock("24:00")).toBe(false);
    expect(isClock("7:30")).toBe(false);
  });

  it("a time is inside its limits, the ends included", () => {
    expect(clockInRange("08:00", "08:00", "21:00")).toBe(true);
    expect(clockInRange("21:00", "08:00", "21:00")).toBe(true);
    expect(clockInRange("21:01", "08:00", "21:00")).toBe(false);
    expect(clockInRange("07:59", "08:00", "21:00")).toBe(false);
    expect(clockInRange("03:00")).toBe(true);
  });

  it("an entry moved to another day keeps its time of day, and never lands in the future", () => {
    const now = new Date(2026, 11, 26, 10, 0);
    const at = new Date(2026, 11, 26, 9, 40).toISOString();
    const moved = new Date(momentOnDay(at, "2026-12-24", now));
    expect([moved.getDate(), moved.getHours(), moved.getMinutes()]).toEqual([24, 9, 40]);
    expect(momentOnDay(at, "2026-12-26", now)).toBe(at); // same day: untouched
    const late = new Date(2026, 11, 20, 18, 0).toISOString();
    expect(momentOnDay(late, "2026-12-26", now)).toBe(now.toISOString()); // 6pm today has not happened yet
    expect(momentOnDay(at, "nonsense", now)).toBe(at);
  });
});
