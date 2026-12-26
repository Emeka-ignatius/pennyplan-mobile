import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { FROM_MY_BUSINESS_CATEGORY_ID } from "@/lib/business/business-fields";
import type { LocalEntry } from "@/lib/offline-sync/db";
import { editEntry, recentEntries, removeEntry, restoreEntry, type EntryChanges, type EntryScope } from "@/lib/offline-sync/outbox";
import { getEntry } from "@/lib/offline-sync/read";
import { getDb } from "@/lib/offline-sync/runtime";
import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

/**
 * Activity's reads and writes. The list comes from the PHONE's diary (`lib/offline-sync`), never from the API, so an entry
 * saved offline shows at once with its "waiting to send" mark, and the whole screen works with no signal. The phone holds
 * the whole diary (the sync's first catch-up brings it all), so search and filters run on it, as on the web.
 *
 * Edits and deletes go through the outbox (`editEntry`, `removeEntry`, `restoreEntry`): saved on the phone first, sent by
 * the sync. Category and channel names come from the API (GET /v1/categories, GET /v1/accounts); their retries follow the
 * app's QueryClient (none with no signal or on a 4xx).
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
  return editEntry(await getDb(), id, changes);
}

/** Marks the entry deleted on the phone and queues the deletion. */
export async function deleteEntry(id: string): Promise<void> {
  await removeEntry(await getDb(), id);
}

/** The Undo after a delete: brings the entry back and queues that too. */
export async function undoDelete(id: string): Promise<void> {
  await restoreEntry(await getDb(), id);
}

// ------------------------------------------------------------------------------ names

export interface CategoryInfo {
  id: string;
  name: string;
  kind: "EXPENSE" | "INCOME";
}

/** GET /v1/categories, as the names the screens show. */
export const categoriesQuery = {
  queryKey: keys.categories,
  queryFn: async (): Promise<CategoryInfo[]> => (await unwrap(api.GET("/v1/categories"))).map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
  staleTime: 10 * 60_000,
};

/**
 * The category names. With no signal (and nothing fetched yet this session) names are unknown, and rows fall back to the
 * note or "Spent". "From my business" is named wherever it shows but never offered to pick (as on the web).
 */
export function useCategoryNames() {
  const { data } = useQuery(categoriesQuery);
  return useNames(data, (c) => c.id !== FROM_MY_BUSINESS_CATEGORY_ID);
}

export interface AccountInfo {
  id: string;
  name: string;
  archived: boolean;
}

/** GET /v1/accounts: the labels a person keeps for where their money lives (OPay, Cash, Ajo). Not bank links. */
export const accountsQuery = {
  queryKey: keys.accounts,
  queryFn: async (): Promise<AccountInfo[]> => (await unwrap(api.GET("/v1/accounts"))).map((a) => ({ id: a.id, name: a.name, archived: a.archivedAt !== null })),
  staleTime: 5 * 60_000,
};

/** The channels to pick from (archived ones left out), and every channel's name, so an old entry still says where it went. */
export function useAccountNames() {
  const { data } = useQuery(accountsQuery);
  return useNames(data, (a) => !a.archived);
}

/** A list to pick from and a name lookup that stay the same object until the data changes, so long lists don't redo work. */
function useNames<T extends { id: string; name: string }>(data: T[] | undefined, offered: (item: T) => boolean) {
  const list = useMemo(() => (data ?? []).filter(offered), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map((data ?? []).map((x) => [x.id, x.name])), [data]);
  const nameOf = useCallback((id: string | null | undefined) => (id ? (byId.get(id) ?? null) : null), [byId]);
  return { list, nameOf };
}
