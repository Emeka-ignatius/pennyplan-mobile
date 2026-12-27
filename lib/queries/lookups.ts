import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import type { components } from "@/lib/api/schema";
import { getUserId } from "@/lib/auth/session";
import { FROM_MY_BUSINESS_CATEGORY_ID } from "@/lib/business/business-fields";
import { loadLastAccount, loadLookups, saveLastAccount, saveLookups, type SavedLookups } from "@/lib/offline-sync/lookups";
import { getDb } from "@/lib/offline-sync/runtime";
import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

/**
 * GET /v1/categories and GET /v1/accounts, each wrapped ONCE for every screen. One rule: a query key holds one shape.
 *
 *  - `keys.categories` / `keys.accounts` hold the API's rows exactly as sent (archived channels included). Every screen's list is a
 *    view of that one cache entry, made with `select` (Settings' places, the name lists below), never a second fetch under the key.
 *    So whichever screen loads first, the others get what they need, the API is asked once, and
 *    `invalidateQueries({ queryKey: keys.accounts })` refreshes them all.
 *  - `keys.savedLookups` holds the names saved on the phone (`loadLookups`), used when the API cannot answer.
 *
 * Each fresh answer is saved on the phone (`saveLookups`, only for the phone's owner, names only, never balances), so names show
 * with no signal. `lib/offline-sync/lookups.ts` is the only writer of that copy. Retries follow the app's QueryClient.
 */

export type Category = components["schemas"]["CategoryResponse"];
export type Account = components["schemas"]["AccountResponse"];

export interface CategoryInfo {
  id: string;
  name: string;
  kind: "EXPENSE" | "INCOME";
  /** the category it sits under (quick add groups by it), or null */
  parentId: string | null;
}

export interface AccountInfo {
  id: string;
  name: string;
  archived: boolean;
}

const toCategoryInfo = (c: Category): CategoryInfo => ({ id: c.id, name: c.name, kind: c.kind, parentId: c.parentId });
const toAccountInfo = (a: Account): AccountInfo => ({ id: a.id, name: a.name, archived: a.archivedAt !== null });

/** Saves a fresh answer for the person signed in now. A save that cannot happen (another person's phone, storage trouble) is skipped. */
async function remember(lookups: { categories?: CategoryInfo[]; accounts?: AccountInfo[] }): Promise<void> {
  const userId = getUserId();
  if (!userId) return;
  try {
    await saveLookups(await getDb(), userId, lookups);
  } catch {
    // the names still show from the answer; the copy is refreshed next time
  }
}

/** GET /v1/categories, the API's rows. Each answer's names are saved on the phone. */
export const categoriesQuery = {
  queryKey: keys.categories,
  queryFn: async (): Promise<Category[]> => {
    const rows = await unwrap(api.GET("/v1/categories"));
    await remember({ categories: rows.map(toCategoryInfo) });
    return rows;
  },
  staleTime: 10 * 60_000,
};

/** GET /v1/accounts, the API's rows, archived ones too: the labels a person keeps for where money lives. Not bank links. */
export const accountsQuery = {
  queryKey: keys.accounts,
  queryFn: async (): Promise<Account[]> => {
    const rows = await unwrap(api.GET("/v1/accounts"));
    await remember({ accounts: rows.map(toAccountInfo) });
    return rows;
  },
  staleTime: 5 * 60_000,
};

// Views of the cached rows. Module-level, so TanStack keeps each result the same object until the rows change.
const categoryInfos = (rows: Category[]) => rows.map(toCategoryInfo);
const accountInfos = (rows: Account[]) => rows.map(toAccountInfo);

/** The names saved on the phone. Read from the diary, so it never waits for a connection. */
export const savedLookupsQuery = {
  queryKey: keys.savedLookups,
  queryFn: async (): Promise<SavedLookups> => loadLookups(await getDb()),
  networkMode: "always" as const,
  staleTime: 0,
  retry: false,
};

/** The category names: the API's when it answers, else the saved copy. "From my business" is named wherever it shows but never offered to pick. */
export function useCategoryNames() {
  const { data } = useQuery({ ...categoriesQuery, select: categoryInfos });
  const saved = useQuery({ ...savedLookupsQuery, enabled: data === undefined });
  return useNames(data ?? saved.data?.categories ?? undefined, (c) => c.id !== FROM_MY_BUSINESS_CATEGORY_ID);
}

/** The channels to pick from (archived ones left out), and every channel's name, so an old entry still says where it went. */
export function useAccountNames() {
  const { data } = useQuery({ ...accountsQuery, select: accountInfos });
  const saved = useQuery({ ...savedLookupsQuery, enabled: data === undefined });
  return useNames(data ?? saved.data?.accounts ?? undefined, (a) => !a.archived);
}

/** A list to pick from and a name lookup that stay the same object until the data changes, so long lists don't redo work. */
function useNames<T extends { id: string; name: string }>(data: T[] | undefined, offered: (item: T) => boolean) {
  const list = useMemo(() => (data ?? []).filter(offered), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map((data ?? []).map((x) => [x.id, x.name])), [data]);
  const nameOf = useCallback((id: string | null | undefined) => (id ? (byId.get(id) ?? null) : null), [byId]);
  return { list, nameOf };
}

// ------------------------------------------------------------------------------ the channel used last

/** The channel picked last time, read from the phone (quick add starts there). Under `diary`, so a save's refresh reads it again. */
export const lastAccountQuery = {
  queryKey: keys.lastAccount,
  queryFn: async (): Promise<string | null> => {
    try {
      return await loadLastAccount(await getDb());
    } catch {
      return null; // not known: quick add simply starts with no channel
    }
  },
  networkMode: "always" as const,
  staleTime: Infinity,
};

/** Remembers the channel just used, for the person signed in now (`saveLastAccount` checks the phone is theirs). Never throws. */
export async function rememberAccount(id: string | null): Promise<void> {
  const userId = getUserId();
  if (!id || !userId) return;
  try {
    await saveLastAccount(await getDb(), userId, id);
  } catch {
    // not kept for next time; harmless
  }
}
