import type { QueryClient } from "@tanstack/react-query";

import { noteRemoved, noteSaved, noteSynced } from "@/components/home/saved-store";
import { TOAST_UNDO_MS } from "@/components/ui/pending-decisions";
import { getUserId } from "@/lib/auth/session";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { homeNativeCopy } from "@/lib/messages-native/home-copy";
import { formatNaira } from "@/lib/money";
import type { LocalEntry, PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry, removeEntry } from "@/lib/offline-sync/outbox";
import { getEntry } from "@/lib/offline-sync/read";
import { sendNow } from "@/lib/offline-sync/runtime";
import { keys } from "@/lib/query/keys";
import { rememberAccount } from "@/lib/queries/add-lists";
import { confirmCapture } from "@/lib/queries/capture";

import { isoFromWhen, type AddDraft } from "./add-logic";

/**
 * Saving from quick add, always through the outbox (lib/offline-sync/CLAUDE.md): `createEntry` makes the client UUID and
 * commits the entry and its outbox row to SQLite in one step, BEFORE any network call. Only then is a send tried.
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
  void rememberAccount(draft.accountId);
  return entry;
}

interface Toaster {
  show: (options: { message: string; action?: { label: string; onPress: () => void } }) => void;
}

/**
 * After an entry is safe on the phone (the web's `useAnnounceSaved`): "Rice ₦4,500 saved on your phone" with a 10-second
 * Undo; then one send; if the server took it, "Rice ₦4,500 saved", the derived numbers refresh, and the capture is
 * confirmed (so the reader learns). With no signal the first toast simply stays: offline is normal.
 */
export async function announceSaved(args: { db: PennyPlanDb; entry: LocalEntry; name: string; captureId: string | null; toast: Toaster; queryClient: QueryClient; lang: Lang }): Promise<void> {
  const { db, entry, name, captureId, toast, queryClient, lang } = args;
  const copy = homeCopy(lang);
  const words = homeNativeCopy(lang);
  const amount = formatNaira(entry.amountKobo);
  let undone = false;

  const refreshDiary = () => queryClient.invalidateQueries({ queryKey: keys.diary });
  const undo = async () => {
    undone = true;
    await removeEntry(db, entry.id);
    noteRemoved(entry.id);
    await refreshDiary();
    toast.show({ message: copy.entryRemoved });
    const outcome = await sendNow(db, getUserId).catch(() => null);
    if (outcome?.state === "synced") void queryClient.invalidateQueries({ queryKey: keys.derived });
  };
  const show = (message: string) => toast.show({ message, action: { label: copy.undo, onPress: () => void undo() } });

  noteSaved({ id: entry.id, amountKobo: entry.amountKobo, type: entry.type }, TOAST_UNDO_MS);
  show(words.savedOnPhoneToast(name, amount));
  await refreshDiary();

  await sendNow(db, getUserId).catch(() => null);
  const after = await getEntry(db, entry.id);
  if (undone || !after || after.deleted) return;
  if (after.synced) {
    noteSynced(entry.id);
    show(words.savedToast(name, amount));
    await Promise.all([refreshDiary(), queryClient.invalidateQueries({ queryKey: keys.derived })]);
    if (captureId) void confirmCapture(captureId, entry.id).catch(() => undefined);
  } else {
    await refreshDiary(); // the cloud mark and the waiting count
  }
}
