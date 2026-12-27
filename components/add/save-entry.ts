import type { QueryClient } from "@tanstack/react-query";

import { lastSave, noteRemoved, noteSaved, noteSynced, savedHere } from "@/components/home/saved-store";
import { TOAST_UNDO_MS } from "@/components/ui/pending-decisions";
import { requestSync } from "@/lib/auth/phone";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { homeNativeCopy } from "@/lib/messages-native/home-copy";
import { formatNaira } from "@/lib/money";
import type { LocalEntry, PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry, removeEntry } from "@/lib/offline-sync/outbox";
import { getEntry } from "@/lib/offline-sync/read";
import { keys } from "@/lib/query/keys";
import { rememberAccount } from "@/lib/queries/add-lists";
import { confirmCapture } from "@/lib/queries/capture";

import { isoFromWhen, type AddDraft } from "./add-logic";

/**
 * Saving from quick add, always through the outbox (lib/offline-sync/CLAUDE.md): `createEntry` makes the client UUID and
 * commits the entry and its outbox row to SQLite in one step. No screen sends anything itself: `requestSync()` moves the
 * pending count and asks the sync triggers for a cycle (lib/auth/phone.ts).
 */
export async function saveDraft(db: PennyPlanDb, draft: AddDraft & { amountKobo: number }, now: Date = new Date()): Promise<LocalEntry> {
  const entry = await createEntry(db, {
    type: draft.type,
    amountKobo: draft.amountKobo,
    occurredAt: isoFromWhen(draft.when, now),
    categoryId: draft.categoryId,
    accountId: draft.accountId,
    note: draft.note,
    counterparty: draft.counterparty,
    confidence: draft.confidence,
    source: draft.source,
  });
  void requestSync();
  void rememberAccount(draft.accountId);
  return entry;
}

export interface Toaster {
  show: (options: { message: string; action?: { label: string; onPress: () => void } }) => void;
}

interface Ctx {
  db: PennyPlanDb;
  toast: Toaster;
  queryClient: QueryClient;
  lang: Lang;
}

/** Everything that reads the diary on the phone: Home's lists (`diary`) and Activity's (under `derived.activity`). */
export const refreshDiaryReads = (queryClient: QueryClient) =>
  Promise.all([queryClient.invalidateQueries({ queryKey: keys.diary }), queryClient.invalidateQueries({ queryKey: [...keys.derived, "activity"] })]);

/** Undo after a save: the entry is marked deleted and the deletion is queued like any change. */
export async function undoSaved(ctx: Ctx, entryId: string): Promise<void> {
  await removeEntry(ctx.db, entryId);
  void requestSync();
  noteRemoved(entryId);
  await refreshDiaryReads(ctx.queryClient);
  ctx.toast.show({ message: homeCopy(ctx.lang).entryRemoved });
}

const undoAction = (ctx: Ctx, entryId: string) => ({ label: homeCopy(ctx.lang).undo, onPress: () => void undoSaved(ctx, entryId) });

/**
 * After an entry is safe on the phone (the web's `useAnnounceSaved`): "Rice ₦4,500 saved on your phone" with a 10-second
 * Undo. When the sync sends it, Home calls `noticeSent` and the toast becomes "Rice ₦4,500 saved".
 */
export async function announceSaved(ctx: Ctx & { entry: LocalEntry; name: string; captureId: string | null }): Promise<void> {
  const { entry, name, captureId } = ctx;
  noteSaved({ id: entry.id, amountKobo: entry.amountKobo, type: entry.type, name, captureId }, TOAST_UNDO_MS);
  ctx.toast.show({ message: homeNativeCopy(ctx.lang).savedOnPhoneToast(name, formatNaira(entry.amountKobo)), action: undoAction(ctx, entry.id) });
  await refreshDiaryReads(ctx.queryClient);
}

/**
 * Called when the diary was read again (after a sync): every quick-add save the server now has is marked sent, its reading
 * is confirmed (so the reader learns), and if its toast is still up it says "saved". Safe to call often.
 */
export async function noticeSent(ctx: Ctx): Promise<void> {
  const words = homeNativeCopy(ctx.lang);
  let any = false;
  for (const item of savedHere().values()) {
    if (item.syncedAt !== null) continue;
    const now = await getEntry(ctx.db, item.id);
    if (!now || now.deleted || !now.synced) continue;
    noteSynced(item.id);
    any = true;
    if (item.captureId) void confirmCapture(item.captureId, item.id).catch(() => undefined);
    if (lastSave() === item.id) ctx.toast.show({ message: words.savedToast(item.name, formatNaira(item.amountKobo)), action: undoAction(ctx, item.id) });
  }
  if (any) await ctx.queryClient.invalidateQueries({ queryKey: keys.derived });
}
