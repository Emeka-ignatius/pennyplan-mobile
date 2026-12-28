import { pressKey, type KeypadKey } from "@/lib/keypad";
import { parseNairaInput } from "@/lib/money";
import type { CaptureResponse } from "@/lib/queries/capture";
import type { CategoryInfo } from "@/lib/queries/add-lists";

/**
 * Quick add's logic, kept pure so it is tested on its own (mirrors the web's `_lib/draft.ts`, `_lib/add/form.ts`,
 * `_lib/add/when.ts` and `_lib/add/suggested-categories.ts`, plus the keypad-on-the-words rule of P2-AddType).
 */

export type EntryType = "EXPENSE" | "INCOME";

// ---- When ----------------------------------------------------------------------------------------------------------
/** Kept as the person's choice (not a clock time), so a sheet left open overnight still means "today" when saved. */
export type When = "today" | "yesterday" | string; // a picked day is "YYYY-MM-DD", the phone's own calendar

const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n: number, now: Date): Date => {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return d;
};

export function whenFromIso(iso: string, now: Date = new Date()): When {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "today";
  const key = dayKey(at);
  if (key === dayKey(now)) return "today";
  if (key === dayKey(daysAgo(1, now))) return "yesterday";
  return key;
}

/** The moment to save: the chosen day at the time of day it is now, never in the future. */
export function isoFromWhen(when: When, now: Date = new Date()): string {
  if (when === "today") return now.toISOString();
  if (when === "yesterday") return daysAgo(1, now).toISOString();
  const [y, m, d] = when.split("-").map(Number);
  if (!y || !m || !d) return now.toISOString();
  const picked = new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds());
  return picked.getTime() > now.getTime() ? now.toISOString() : picked.toISOString();
}

// ---- The words and the keypad ---------------------------------------------------------------------------------------
/** The API's limit for one message. */
export const MAX_CHARS = 500;

/**
 * The keypad edits the number at the END of the words ("rice 4" + "5" -> "rice 45"; "rice" + "4" -> "rice 4"), with the
 * same rules as every keypad (`lib/keypad.ts`: "k" adds three zeros, no leading zeros, nothing too large to keep). The
 * backspace takes off the last character, whatever it is, so the person can also correct words.
 */
export function pressOnWords(text: string, key: KeypadKey): string {
  if (key === "back") return text.slice(0, -1);
  const digits = /(\d*)$/.exec(text)?.[1] ?? "";
  const head = text.slice(0, text.length - digits.length);
  const next = pressKey(digits, key);
  if (next === digits) return text;
  const gap = digits === "" && head !== "" && !/\s$/.test(head) ? " " : "";
  return (head + gap + next).slice(0, MAX_CHARS);
}

/** The first amount a person wrote ("4500", "1,500", "5k", "1.5k"). The same rule the web uses when it cannot reach the server. */
export const firstAmount = (text: string) => /\d[\d,]*(?:\.\d{1,2})?\s*[km]?\b/i.exec(text)?.[0]?.trim() ?? "";

/** What can be read on the phone itself, with no signal: the amount, and the words around it (kept as the note). */
export function readOnPhone(text: string): { amountKobo: number | null; words: string } {
  const token = firstAmount(text);
  const parsed = token ? parseNairaInput(token) : null;
  const words = (token ? text.replace(token, " ") : text).replace(/\s+/g, " ").trim();
  return { amountKobo: parsed && parsed.ok ? parsed.kobo : null, words };
}

// ---- The card -------------------------------------------------------------------------------------------------------
/** Everything about the entry being added. Typing, pasting, speaking and receipts all fill this same card. */
export interface AddDraft {
  type: EntryType;
  amountKobo: number | null;
  categoryId: string | null;
  accountId: string | null;
  /** the channel was not in the words: the last one used was put in, so the card asks to check it */
  accountGuessed: boolean;
  when: When;
  note: string;
  counterparty: string | null;
  confidence: number | null;
  /** set when the words were read by the API, so it can be told the card was right */
  captureId: string | null;
  reasons: string[];
  /** read on the phone only (no signal): the card says so */
  offline: boolean;
  /** the words the card was read from ("We read: …") */
  heard: string | null;
  source: "MANUAL" | "ALERT" | "VOICE" | "RECEIPT";
}

export const blankDraft = (type: EntryType = "EXPENSE"): AddDraft => ({
  type,
  amountKobo: null,
  categoryId: null,
  accountId: null,
  accountGuessed: false,
  when: "today",
  note: "",
  counterparty: null,
  confidence: null,
  captureId: null,
  reasons: [],
  offline: false,
  heard: null,
  source: "MANUAL",
});

/** Where a reading came from, as the entry records it: a bank alert, a voice note, a receipt, or typed. */
export const sourceOf = (channel: CaptureResponse["channel"]): AddDraft["source"] => (channel === "ALERT" || channel === "VOICE" || channel === "RECEIPT" ? channel : "MANUAL");

/** What kind of entry a category is for, when the phone knows it (the categories list may not have arrived yet). */
export type KindOf = (categoryId: string) => EntryType | undefined;

/**
 * The API's reading of words as a card. `picked` holds what the person already chose on the sheet, which always wins: a
 * chosen type, or a chosen category (which brings its own type). With neither, the reading decides, so a bank alert that
 * says money came IN is money in. Only send `type` in `picked` when the person (or a link) chose it: the sheet's starting
 * "Spent" is not a choice. A category never ends up on the other kind of entry (`fitCategory`).
 */
export function draftFromCapture(
  capture: CaptureResponse,
  heard: string,
  picked: Partial<Pick<AddDraft, "categoryId" | "accountId" | "type">> = {},
  now: Date = new Date(),
  kindOf: KindOf = () => undefined,
): AddDraft {
  const d = capture.draft;
  const type = picked.type ?? (picked.categoryId ? kindOf(picked.categoryId) : undefined) ?? d.type;
  // The reader's category belongs to the reader's type; it is kept only while the entry is still that kind.
  const readCategory = d.category?.id ?? null;
  const categoryId = picked.categoryId ?? (readCategory && (kindOf(readCategory) ?? d.type) === type ? readCategory : null);
  return fitCategory(
    {
      type,
      amountKobo: d.canSave ? d.amountKobo : null,
      categoryId,
      accountId: picked.accountId ?? d.accountId,
      accountGuessed: false,
      when: whenFromIso(d.occurredAt, now),
      note: d.note ?? "",
      counterparty: d.counterparty,
      confidence: d.confidence,
      captureId: capture.id,
      reasons: d.reasons,
      offline: false,
      heard,
      source: sourceOf(capture.channel),
    },
    kindOf,
  );
}

/**
 * The last check before a card is saved: a category known to be for the other kind of entry is dropped (the entry is kept,
 * with no category), so an expense can never be saved with an income category. The diary checks again (`createEntry`).
 */
export function fitCategory<T extends { type: EntryType; categoryId: string | null }>(draft: T, kindOf: KindOf): T {
  if (!draft.categoryId) return draft;
  const kind = kindOf(draft.categoryId);
  return kind && kind !== draft.type ? { ...draft, categoryId: null } : draft;
}

/** With no signal the words cannot be read properly: a card with the amount found and the words as the note. */
export function draftOnPhone(text: string, picked: Partial<AddDraft> = {}): AddDraft {
  const { amountKobo, words } = readOnPhone(text);
  return { ...blankDraft(picked.type), ...picked, amountKobo, note: words, offline: true, heard: text.trim() };
}

/** When nothing in the words named a channel, start on the one used last time (and say so on the card). */
export function withLastAccount(draft: AddDraft, last: string | null, known: readonly { id: string }[]): AddDraft {
  if (draft.accountId || !last || !known.some((a) => a.id === last)) return draft;
  return { ...draft, accountId: last, accountGuessed: true };
}

/**
 * SPEC 13.1 item 6 (recommended answer): a confident TYPED entry saves at once with the Undo toast; anything the reader
 * was unsure about shows the Confirm Card. Pasted text always shows the Card. The amount the person can see on the
 * sheet must be the amount saved, so a reading that found a different one is checked too.
 */
export function needsCard(capture: CaptureResponse, from: "type" | "paste", amountOnSheet: number | null): boolean {
  if (from === "paste") return true;
  const d = capture.draft;
  if (!d.canSave || d.amountKobo === null) return true;
  if (d.level !== "high" || d.reasons.length > 0) return true;
  if (capture.debtHint) return true;
  return amountOnSheet !== null && amountOnSheet !== d.amountKobo;
}

/** A category belongs to one kind of entry; keep it only if it still fits the kind just chosen. */
export function withType(draft: AddDraft, type: EntryType, kindOf: (categoryId: string) => EntryType | undefined): AddDraft {
  return { ...draft, type, categoryId: draft.categoryId && kindOf(draft.categoryId) === type ? draft.categoryId : null };
}

/**
 * The few categories offered as one-tap chips: the ones this person uses most, then the main categories in the usual
 * order. Only categories of the right kind. Deleted entries do not count.
 */
export function suggestedCategories(entries: readonly { categoryId: string | null; type: EntryType; deleted: boolean }[], list: readonly CategoryInfo[], type: EntryType, count = 6): CategoryInfo[] {
  const ofType = list.filter((c) => c.kind === type);
  const known = new Map(ofType.map((c) => [c.id, c]));
  const uses = new Map<string, number>();
  for (const e of entries) if (!e.deleted && e.type === type && e.categoryId && known.has(e.categoryId)) uses.set(e.categoryId, (uses.get(e.categoryId) ?? 0) + 1);
  const mostUsed = [...uses.entries()].sort((a, b) => b[1] - a[1] || ofType.indexOf(known.get(a[0])!) - ofType.indexOf(known.get(b[0])!)).map(([id]) => known.get(id)!);
  const picked: CategoryInfo[] = [];
  for (const c of [...mostUsed, ...ofType.filter((c) => c.parentId === null)]) {
    if (picked.length >= count) break;
    if (!picked.some((p) => p.id === c.id)) picked.push(c);
  }
  return picked;
}

/** The words a saved entry is called by in a toast: the person's own words first ("Rice"), then the category. */
export function savedName(note: string, categoryName: string | null, fallback: string): string {
  const words = note.trim();
  if (!words) return categoryName ?? fallback;
  const named = words.charAt(0).toUpperCase() + words.slice(1);
  return named.length > 24 ? `${named.slice(0, 22).trimEnd()}…` : named;
}
