import type { Lang } from "@/lib/messages/messages";
import type { Channel, MoneyPlaceType, NotificationTest, NotificationType, Pref, QuietHours } from "@/lib/queries/settings";

/**
 * The Settings screens' small rules, the same as the web's app/app/settings/_lib/settings.ts, kept free of React so
 * settings-logic.test.ts can check them.
 */

// ---------------------------------------------------------------------------------------------- the person

/** Two letters for the round picture: first letters of the first two words of the name, else of the email. */
export function initials(name: string | null | undefined, email: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length) return words.slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  return (email ?? "?").trim()[0]?.toUpperCase() ?? "?";
}

/** The app offers English and Pidgin only (spec 13.3); a person set to another language reads English here. */
export const appLang = (language: string | null | undefined): Lang => (language === "PCM" ? "PCM" : "EN");

// ---------------------------------------------------------------------------------------------- reminders

/** Which calm line follows "Send me a test notification": only this phone's (the app's) result counts; email is not shown. */
export type PushTestLine = "testSent" | "testNoPhone" | "testNotSetUp" | "testGone" | "testCouldNotSend" | "testTooSoon" | "testOffline";

export function pushTestLine(outcome: { result: NotificationTest } | { problem: unknown }): PushTestLine {
  if ("result" in outcome) {
    const lines: Record<NotificationTest["app"], PushTestLine> = { sent: "testSent", no_phone: "testNoPhone", not_set_up: "testNotSetUp", gone: "testGone", failed: "testCouldNotSend" };
    return lines[outcome.result.app] ?? "testCouldNotSend";
  }
  const p = outcome.problem as { offline?: boolean; status?: number } | null;
  if (p?.offline) return "testOffline";
  if (p?.status === 429) return "testTooSoon";
  return "testCouldNotSend";
}

export const hasChannel = (channels: readonly Channel[], channel: Channel): boolean => channels.includes(channel);

/** Turns one channel on or off and leaves every other one exactly as it was (push is M9's, and must survive). */
export const withChannel = (channels: readonly Channel[], channel: Channel, on: boolean): Channel[] => {
  const rest = channels.filter((c) => c !== channel);
  return on ? [...rest, channel] : rest;
};

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Quiet hours are two clock times that differ. The window may run past midnight (22:00 to 06:00). */
export const validQuiet = (q: { start: string; end: string }): boolean => CLOCK.test(q.start) && CLOCK.test(q.end) && q.start !== q.end;

export const DEFAULT_QUIET = { start: "22:00", end: "06:00" } as const;

/** Until the person picks one, the daily reminder comes at 8pm (the web's words: "Until you do, we remind you at 8pm"). */
export const DEFAULT_REMINDER = "20:00";

/** The daily reminder is only ever sent between 8am and 9pm (the server refuses any other time too). */
export const REMINDER_EARLIEST = "08:00";
export const REMINDER_LATEST = "21:00";
export const reminderTimeOk = (time: string): boolean => CLOCK.test(time) && time >= REMINDER_EARLIEST && time <= REMINDER_LATEST;

/** The times offered for the daily reminder: on the hour, 8am to 9pm. */
export const REMINDER_TIMES: readonly string[] = Array.from({ length: 14 }, (_, i) => `${String(8 + i).padStart(2, "0")}:00`);

/** The times offered for quiet hours: every hour of the day. */
export const QUIET_TIMES: readonly string[] = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, "0")}:00`);

/** A saved time the chips do not have (e.g. 19:30 set on the web) is still offered, so it is never lost by looking. */
export const withCurrent = (times: readonly string[], current: string | null): string[] => (current && !times.includes(current) ? [...times, current].sort() : [...times]);

/** "20:00" -> "8:00 pm", as the artboard writes it. */
export function clockLabel(time: string): string {
  const match = CLOCK.exec(time);
  if (!match) return time;
  const [h, m] = time.split(":").map(Number);
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/**
 * One quiet-hours setting for every kind of notice, since a person thinks "don't disturb me at night", not of five
 * clocks. The shared window; null when all are off or they disagree (shown as off, and saving sets them all the same).
 */
export function sharedQuiet(prefs: readonly { quietHours: QuietHours }[]): QuietHours {
  const first = prefs[0]?.quietHours ?? null;
  if (!first) return null;
  return prefs.every((p) => p.quietHours?.start === first.start && p.quietHours?.end === first.end) ? first : null;
}

/** "3 of 5 on", for the Settings row. */
export const remindersOn = (prefs: readonly Pick<Pref, "enabled">[]): { on: number; of: number } => ({ on: prefs.filter((p) => p.enabled).length, of: prefs.length });

/** The daily reminder first (it has its own card), then the rest in the server's order. */
export function splitPrefs<T extends { type: NotificationType }>(prefs: readonly T[]): { daily: T | null; more: T[] } {
  return { daily: prefs.find((p) => p.type === "DAILY_REMINDER") ?? null, more: prefs.filter((p) => p.type !== "DAILY_REMINDER") };
}

// ---------------------------------------------------------------------------------------------- where money lives

/** Where money lives for most people we built this for, with the kind each one is. One tap adds it (as the web). */
export const PLACE_PRESETS: readonly { name: string; type: MoneyPlaceType }[] = [
  { name: "Cash", type: "CASH" },
  { name: "OPay", type: "WALLET" },
  { name: "PalmPay", type: "WALLET" },
  { name: "Moniepoint", type: "BANK" },
  { name: "Kuda", type: "BANK" },
  { name: "GTBank", type: "BANK" },
  { name: "Access", type: "BANK" },
  { name: "Zenith", type: "BANK" },
  { name: "First Bank", type: "BANK" },
  { name: "UBA", type: "BANK" },
  { name: "Ajo", type: "AJO" },
];

export const PLACE_KINDS: readonly MoneyPlaceType[] = ["BANK", "WALLET", "CASH", "AJO", "OTHER"];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Is there already one with this name? Compared without caring about capitals or spaces at the ends. */
export const nameTaken = (list: readonly { id: string; name: string }[], name: string, exceptId?: string): boolean => !!name.trim() && list.some((x) => x.id !== exceptId && same(x.name, name));

/** The presets not added yet. */
export const presetsLeft = (places: readonly { name: string }[]): typeof PLACE_PRESETS => PLACE_PRESETS.filter((p) => !places.some((a) => same(a.name, p.name)));
