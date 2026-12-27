import { useQuery } from "@tanstack/react-query";

import type { LocalEntry } from "@/lib/offline-sync/db";
import { editEntry, recentEntries, removeEntry, restoreEntry, type EntryChanges, type EntryScope } from "@/lib/offline-sync/outbox";
import { getEntry } from "@/lib/offline-sync/read";
import { requestSync } from "@/lib/auth/phone";
import { getDb } from "@/lib/offline-sync/runtime";
import { keys } from "@/lib/query/keys";

/**
 * Activity's reads and writes. The list comes from the PHONE's diary (`lib/offline-sync`), never from the API, so an entry
 * saved offline shows at once with its "waiting to send" mark, and the whole screen works with no signal. The phone holds
 * the whole diary (the sync's first catch-up brings it all), so search and filters run on it, as on the web.
 *
 * Edits and deletes go through the outbox (`editEntry`, `removeEntry`, `restoreEntry`): saved on the phone first, sent by
 * the sync (`requestSync()` after each asks for a send at once). Category and channel names come from
 * `lib/queries/lookups.ts` (and work with no signal).
 */

/** How many entries one screenful reads from the diary; "Show older entries" reads this many more. */
export const ACTIVITY_PAGE = 1000;

/** Newest first, deleted ones left out, in the scope asked for ("personal" never shows business money). */
export const activityEntriesQuery = (scope: EntryScope, limit: number) => ({
  queryKey: keys.activityEntries(scope, limit),
  queryFn: async (): Promise<LocalEntry[]> => recentEntries(await getDb(), limit, scope),
  // The diary is on the phone: a read never waits for a connection.
  networkMode: "always" as const,
  staleTime: 0,
  retry: false,
});

export const useActivityEntries = (scope: EntryScope, limit: number) => useQuery(activityEntriesQuery(scope, limit));

/** One entry from the diary for the entry sheet, or null when it is gone (deleted here or on another phone). */
export const useLocalEntry = (id: string | null) =>
  useQuery({
    enabled: id !== null,
    queryKey: keys.activityEntry(id ?? ""),
    queryFn: async (): Promise<LocalEntry | null> => {
      const entry = await getEntry(await getDb(), id ?? "");
      return entry && !entry.deleted ? entry : null;
    },
    networkMode: "always",
    staleTime: 0,
    retry: false,
  });

/** Saves a change on the phone and queues it (last write wins). Throws when the diary refuses it; the screen keeps what was typed. */
export async function saveEntryChange(id: string, changes: EntryChanges): Promise<LocalEntry> {
  const entry = await editEntry(await getDb(), id, changes);
  void requestSync();
  return entry;
}

/** Marks the entry deleted on the phone and queues the deletion. */
export async function deleteEntry(id: string): Promise<void> {
  await removeEntry(await getDb(), id);
  void requestSync();
}

/** The Undo after a delete: brings the entry back and queues that too. */
export async function undoDelete(id: string): Promise<void> {
  await restoreEntry(await getDb(), id);
  void requestSync();
}

// ------------------------------------------------------------------------------ names

// Category and channel names come from the one canonical query each (lib/queries/lookups.ts): the API's answer when it comes,
// the copy saved on the phone with no signal. Same `{ list, nameOf }` shape as before.
export { accountsQuery, categoriesQuery, useAccountNames, useCategoryNames, type AccountInfo, type CategoryInfo } from "./lookups";
