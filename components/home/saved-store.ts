import { useSyncExternalStore } from "react";

/**
 * What quick add saved during this run of the app, so Home can show the effect at once (P2-Saved, P2-SavedOffline):
 * the safe-to-spend number drops by a spend that is still on the phone (the server cannot count it yet), and the line
 * "Was ₦4,700 before this spend" shows while the save's toast is up. Memory only; the diary itself is in SQLite.
 */
export interface SavedHere {
  id: string;
  amountKobo: number;
  type: "EXPENSE" | "INCOME";
  /** what its toast calls it ("Rice") */
  name: string;
  /** the reading it came from, confirmed to the API once the entry is sent */
  captureId: string | null;
  /** Date.now() when this phone saw the server take it; until the server's numbers are newer than this, it is still counted */
  syncedAt: number | null;
}

let saved = new Map<string, SavedHere>();
let last: { id: string; until: number } | null = null;
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version += 1;
  listeners.forEach((l) => l());
};

export function noteSaved(entry: Omit<SavedHere, "syncedAt">, showWasFor: number, now = Date.now()): void {
  saved = new Map(saved).set(entry.id, { ...entry, syncedAt: null });
  last = { id: entry.id, until: now + showWasFor };
  emit();
}

export function noteSynced(id: string, now = Date.now()): void {
  const e = saved.get(id);
  if (!e) return;
  saved = new Map(saved).set(id, { ...e, syncedAt: now });
  emit();
}

/** Undo: the entry no longer counts and its "Was …" line goes. */
export function noteRemoved(id: string): void {
  if (!saved.has(id) && last?.id !== id) return;
  saved = new Map(saved);
  saved.delete(id);
  if (last?.id === id) last = null;
  emit();
}

export function clearLastSave(id: string): void {
  if (last?.id !== id) return;
  last = null;
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => version;

/** Re-renders when anything here changes; read with `savedHere()` / `lastSave()`. */
export const useSavedStore = () => useSyncExternalStore(subscribe, snapshot, snapshot);
export const savedHere = (): ReadonlyMap<string, SavedHere> => saved;
export const lastSave = (now = Date.now()): string | null => (last && last.until > now ? last.id : null);

/** For tests only. */
export const __resetSavedStore = () => {
  saved = new Map();
  last = null;
  emit();
};

/**
 * Today's spend still to take off the server's safe-to-spend figure: spends saved here that are not on the server yet, or
 * that reached it after the server's figure was worked out (`numbersAt`, TanStack's dataUpdatedAt).
 */
export function notYetCounted(todays: readonly { id: string; type: "EXPENSE" | "INCOME"; amountKobo: number; synced: boolean; deleted: boolean }[], numbersAt: number): number {
  let kobo = 0;
  for (const e of todays) {
    const here = saved.get(e.id);
    if (!here || e.deleted || e.type !== "EXPENSE") continue;
    const counted = !e.synced || (here.syncedAt !== null && numbersAt < here.syncedAt);
    if (counted) kobo += e.amountKobo;
  }
  return kobo;
}
