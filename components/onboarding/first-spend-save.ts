import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry } from "@/lib/offline-sync/outbox";
import { readText } from "@/lib/queries/onboarding";

import { draftFromCapture, offlineDraft, type FirstDraft } from "./first-spend-draft";

/**
 * "Log it" on the first-spend step (the web's `FirstSpend.log`): use the read-back already on screen, or read the words
 * now, or (no signal) take the first amount typed. The entry goes into the phone's diary and outbox first (a client
 * UUID, committed before any network call), so it works with no signal and is never lost.
 */
export type LogOutcome = { ok: true; entryId: string; captureId: string | null } | { ok: false; reason: "no-amount" };

export interface LogDeps {
  read: typeof readText;
  create: typeof createEntry;
}
const REAL: LogDeps = { read: readText, create: createEntry };

export async function logFirstSpend(
  { db, typed, draft, defaultAccountId }: { db: PennyPlanDb; typed: string; draft: FirstDraft | null; defaultAccountId: string | null },
  deps: LogDeps = REAL,
): Promise<LogOutcome> {
  const words = typed.trim();
  if (!words) return { ok: false, reason: "no-amount" };
  let card = draft;
  if (!card) {
    try {
      card = draftFromCapture(await deps.read(words));
    } catch {
      card = offlineDraft(words); // no signal: keep the words and the number found
    }
  }
  if (!card) return { ok: false, reason: "no-amount" };
  const entry = await deps.create(db, {
    type: card.type,
    amountKobo: card.amountKobo,
    occurredAt: card.occurredAt,
    categoryId: card.categoryId,
    accountId: card.accountId ?? defaultAccountId,
    note: card.note,
    counterparty: card.counterparty,
    confidence: card.confidence,
  });
  return { ok: true, entryId: entry.id, captureId: card.captureId };
}
