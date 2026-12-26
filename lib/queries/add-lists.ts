import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { FROM_MY_BUSINESS_CATEGORY_ID } from "@/lib/business/business-fields";
import { meta } from "@/lib/offline-sync/db";
import { getDb } from "@/lib/offline-sync/runtime";
import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

/**
 * The two lists quick add and Home need to name things: categories and the places money lives (accounts). Each is kept
 * on the phone (the diary's `meta` table, which belongs to the person signed in and is parked/cleared with their diary),
 * so names show with no signal. The saved copy shows at once; the server's list replaces it when we can reach it.
 * Mirrors the web's `useCategories` and `useAccountList`.
 */

export interface CategoryInfo {
  id: string;
  name: string;
  kind: "EXPENSE" | "INCOME";
  parentId: string | null;
}

export type AccountType = "BANK" | "WALLET" | "CASH" | "AJO" | "OTHER";
export interface AccountInfo {
  id: string;
  name: string;
  type: AccountType;
}

const CATEGORIES_KEY = "categories";
const ACCOUNTS_KEY = "accounts";
const LAST_ACCOUNT_KEY = "lastAccount";

async function readSaved<T>(key: string): Promise<T | null> {
  try {
    const value = await meta.get((await getDb()).sql, key);
    return value ? (JSON.parse(value) as T) : null;
  } catch {
    return null; // a damaged or missing copy is ignored; the server's list replaces it
  }
}

async function save(key: string, value: string): Promise<void> {
  try {
    await meta.put((await getDb()).sql, key, value);
  } catch {
    // not kept for next time; harmless
  }
}

// Reads of the phone's own copy run with no signal too (TanStack pauses "online" queries while offline).
const savedQuery = <T>(key: string) => ({ queryKey: [...keys.diary, "saved", key] as const, queryFn: () => readSaved<T>(key), networkMode: "always" as const, staleTime: Infinity });

/** GET /v1/categories, kept on the phone. */
export const categoriesQuery = {
  queryKey: keys.categories,
  queryFn: async (): Promise<CategoryInfo[]> => {
    const rows = await unwrap(api.GET("/v1/categories"));
    const list = rows.map((c) => ({ id: c.id, name: c.name, kind: c.kind, parentId: c.parentId }));
    void save(CATEGORIES_KEY, JSON.stringify(list));
    return list;
  },
  staleTime: 10 * 60_000,
};

export function useCategories() {
  const saved = useQuery(savedQuery<CategoryInfo[]>(CATEGORIES_KEY));
  const server = useQuery(categoriesQuery);
  const everything = server.data ?? saved.data ?? null;
  return useMemo(() => {
    const all = everything ?? [];
    // "From my business" names the personal side of a business withdrawal; it is never offered to pick.
    const list = all.filter((c) => c.id !== FROM_MY_BUSINESS_CATEGORY_ID);
    const nameOf = (id: string | null | undefined) => all.find((c) => c.id === id)?.name ?? null;
    return { list, nameOf, ready: list.length > 0 };
  }, [everything]);
}

/**
 * GET /v1/accounts (not archived), kept on the phone. Labels only: PennyPlan never links or reads a bank. Same key and the
 * same data as Settings' `moneyPlacesQuery` (lib/queries/settings.ts on feat/mobile), so the two share one cache entry
 * and can be folded into one at merge.
 */
export const accountsQuery = {
  queryKey: keys.accounts,
  queryFn: async () => {
    const list = (await unwrap(api.GET("/v1/accounts"))).filter((a) => !a.archivedAt);
    void save(ACCOUNTS_KEY, JSON.stringify(list.map(({ id, name, type }) => ({ id, name, type }))));
    return list;
  },
  staleTime: 5 * 60_000,
};

export function useAccountList(): AccountInfo[] {
  const saved = useQuery(savedQuery<AccountInfo[]>(ACCOUNTS_KEY));
  const server = useQuery(accountsQuery);
  return useMemo(() => server.data?.map(({ id, name, type }) => ({ id, name, type })) ?? saved.data ?? [], [server.data, saved.data]);
}

/** The place money came from last time, so the next entry starts there ("We used your last one"). */
export const lastAccount = (): Promise<string | null> => readSaved<string>(LAST_ACCOUNT_KEY);
export const rememberAccount = (id: string | null): Promise<void> => (id ? save(LAST_ACCOUNT_KEY, JSON.stringify(id)) : Promise.resolve());
export const lastAccountQuery = savedQuery<string>(LAST_ACCOUNT_KEY);
