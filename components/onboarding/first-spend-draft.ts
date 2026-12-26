import type { components } from "@/lib/api/schema";
import { parseNairaInput } from "@/lib/money";

/**
 * The first-spend step's read-back card, from the words typed: a mirror of the web's `app/app/_lib/draft.ts` (the part
 * the step uses). Amounts stay integer kobo from the API to the outbox; naira text is only for reading what was typed.
 */
export type CaptureResponse = components["schemas"]["CaptureResponse"];

export interface FirstDraft {
  captureId: string | null;
  amountKobo: number;
  type: "EXPENSE" | "INCOME";
  categoryId: string | null;
  categoryName: string | null;
  accountId: string | null;
  occurredAt: string;
  note: string;
  counterparty: string | null;
  confidence: number | null;
  offline: boolean;
}

/** The API's reading of the words. Null when no amount was found (the screen asks for one, kindly). */
export function draftFromCapture(capture: CaptureResponse): FirstDraft | null {
  const d = capture.draft;
  if (!d.canSave || d.amountKobo === null || d.amountKobo <= 0) return null;
  return {
    captureId: capture.id,
    amountKobo: d.amountKobo,
    type: d.type,
    categoryId: d.category?.id ?? null,
    categoryName: d.category?.name ?? null,
    accountId: d.accountId,
    occurredAt: d.occurredAt,
    note: d.note ?? "",
    counterparty: d.counterparty,
    confidence: d.confidence,
    offline: false,
  };
}

/** The first number a person typed, used only when the words cannot be read on the server. */
export const firstAmount = (text: string): string => /\d[\d,]*(?:\.\d{1,2})?\s*[km]?\b/i.exec(text)?.[0]?.trim() ?? "";

/**
 * With no signal the words cannot be read, so the entry is the first amount typed, today, with the words as its note
 * (the web's `offlineDraft`). Null when there is no amount in what was typed.
 */
export function offlineDraft(typed: string, now: Date = new Date()): FirstDraft | null {
  const amount = parseNairaInput(firstAmount(typed));
  if (!amount.ok) return null;
  return {
    captureId: null,
    amountKobo: amount.kobo,
    type: "EXPENSE",
    categoryId: null,
    categoryName: null,
    accountId: null,
    occurredAt: now.toISOString(),
    note: typed.trim(),
    counterparty: null,
    confidence: null,
    offline: true,
  };
}

/** Same calendar day on this phone. */
export const isToday = (iso: string, now: Date = new Date()): boolean => new Date(iso).toDateString() === now.toDateString();
