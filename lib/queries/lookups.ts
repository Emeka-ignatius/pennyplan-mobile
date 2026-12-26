import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { getUserId } from "@/lib/auth/session";
import { FROM_MY_BUSINESS_CATEGORY_ID } from "@/lib/business/business-fields";
import { loadLookups, saveLookups, type SavedLookups } from "@/lib/offline-sync/lookups";
import { getDb } from "@/lib/offline-sync/runtime";
import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

/**
 * Category and channel (account) names for any screen, with no signal too. The API's answer is used when it comes, and each fresh
 * answer is saved on the phone (`saveLookups`, only for the phone's owner); when the API cannot answer (no signal, nothing fetched
 * yet), the saved copy is used (`loadLookups`). As on the web (`useCategories`, `useAccountList`). Retries follow the app's
 * QueryClient (none with no signal or on a 4xx).
 *
 * `useCategoryNames()` / `useAccountNames()` return `{ list, nameOf }`, the same shape as the ones in `lib/queries/activity.ts`, so
 * they are a drop-in.
 */

export interface CategoryInfo {
  id: string;
  name: string;
  kind: "EXPENSE" | "INCOME";
}

export interface AccountInfo {
  id: string;
  name: string;
  archived: boolean;
}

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

/** GET /v1/categories, as the names the screens show; each answer is saved on the phone. */
export const categoriesQuery = {
  queryKey: keys.categories,
  queryFn: async (): Promise<CategoryInfo[]> => {
    const list = (await unwrap(api.GET("/v1/categories"))).map((c): CategoryInfo => ({ id: c.id, name: c.name, kind: c.kind }));
    await remember({ categories: list });
    return list;
  },
  staleTime: 10 * 60_000,
};

/** GET /v1/accounts: the labels a person keeps for where their money lives (OPay, Cash, Ajo). Not bank links. Each answer is saved. */
export const accountsQuery = {
  queryKey: keys.accounts,
  queryFn: async (): Promise<AccountInfo[]> => {
    const list = (await unwrap(api.GET("/v1/accounts"))).map((a): AccountInfo => ({ id: a.id, name: a.name, archived: a.archivedAt !== null }));
    await remember({ accounts: list });
    return list;
  },
  staleTime: 5 * 60_000,
};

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
  const { data } = useQuery(categoriesQuery);
  const saved = useQuery({ ...savedLookupsQuery, enabled: data === undefined });
  return useNames(data ?? saved.data?.categories ?? undefined, (c) => c.id !== FROM_MY_BUSINESS_CATEGORY_ID);
}

/** The channels to pick from (archived ones left out), and every channel's name, so an old entry still says where it went. */
export function useAccountNames() {
  const { data } = useQuery(accountsQuery);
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
