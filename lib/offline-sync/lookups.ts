import { meta, type PennyPlanDb } from "./db";
import type { Queryable } from "./sql";

/**
 * The category and channel (account) names the phone remembers, so a row still says "Food" and "OPay" with no signal. The web keeps
 * the same two lists in Dexie `meta` (`lib/queries/categories.ts`, `lib/queries/accounts.ts`); here they are two `meta` rows, so no
 * schema change. They are the person's own data: written only for the phone's owner, removed by `clearLocalData`, and parked and
 * handed back with the rest of the diary by `switchOwner` (a person with nothing unsent refills them from the server, as with entries).
 *
 * Only what a screen shows is kept: id, name, and the category's kind and parent (quick add groups by it) or whether the channel was
 * archived. No balances. The channel picked last time (`saveLastAccount`) is kept the same way, in its own `meta` row.
 */
export interface SavedCategory {
  id: string;
  name: string;
  kind: "EXPENSE" | "INCOME";
  /** the category it sits under (one level), or null; a copy saved before this was kept reads as null */
  parentId: string | null;
}

export interface SavedAccount {
  id: string;
  name: string;
  /** archived channels are not offered to pick, but old entries still show their name */
  archived: boolean;
}

/** null: the phone has not been told yet (or its copy could not be read). */
export interface SavedLookups {
  categories: SavedCategory[] | null;
  accounts: SavedAccount[] | null;
}

const CATEGORIES_KEY = "categories";
const ACCOUNTS_KEY = "accounts";
const LAST_ACCOUNT_KEY = "lastAccount";
const OWNER_KEY = "ownerId";

const toCategory = (c: SavedCategory): SavedCategory => ({ id: c.id, name: c.name, kind: c.kind, parentId: typeof c.parentId === "string" ? c.parentId : null });
const toAccount = (a: SavedAccount): SavedAccount => ({ id: a.id, name: a.name, archived: a.archived });

/**
 * Remembers the server's latest lists (either or both). Returns false, writing nothing, unless the phone already belongs to `userId`:
 * a lookup never claims a phone and never overwrites another person's names.
 */
export async function saveLookups(db: PennyPlanDb, userId: string, lookups: { categories?: SavedCategory[]; accounts?: SavedAccount[] }): Promise<boolean> {
  return db.transaction(async (tx) => {
    if ((await meta.get(tx, OWNER_KEY)) !== userId) return false;
    if (lookups.categories) await meta.put(tx, CATEGORIES_KEY, JSON.stringify(lookups.categories.map(toCategory)));
    if (lookups.accounts) await meta.put(tx, ACCOUNTS_KEY, JSON.stringify(lookups.accounts.map(toAccount)));
    return true;
  });
}

const isCategory = (c: unknown): c is SavedCategory => {
  const x = c as Partial<SavedCategory> | null;
  return typeof x?.id === "string" && typeof x.name === "string" && (x.kind === "EXPENSE" || x.kind === "INCOME");
};
const isAccount = (a: unknown): a is SavedAccount => {
  const x = a as Partial<SavedAccount> | null;
  return typeof x?.id === "string" && typeof x.name === "string" && typeof x.archived === "boolean";
};

function parseList<T>(value: string | undefined, valid: (item: unknown) => item is T, shape: (item: T) => T): T[] | null {
  if (value === undefined) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(valid).map(shape); // a damaged row is left out; the server's next answer replaces the whole list
  } catch {
    return null; // an unreadable copy is the same as never having been told
  }
}

/** What the phone remembers (for screens with no signal). Read only after the phone was claimed for the person on screen. */
export async function loadLookups(db: PennyPlanDb): Promise<SavedLookups> {
  const [categories, accounts] = await Promise.all([meta.get(db.sql, CATEGORIES_KEY), meta.get(db.sql, ACCOUNTS_KEY)]);
  return { categories: parseList(categories, isCategory, toCategory), accounts: parseList(accounts, isAccount, toAccount) };
}

/**
 * Remembers the channel (account) a person used last, so quick add starts there next time. Same rule as `saveLookups`: written only
 * when the phone already belongs to `userId`, never claims a phone. Cleared and parked with the rest of `meta`.
 */
export async function saveLastAccount(db: PennyPlanDb, userId: string, accountId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    if ((await meta.get(tx, OWNER_KEY)) !== userId) return false;
    await meta.put(tx, LAST_ACCOUNT_KEY, JSON.stringify(accountId));
    return true;
  });
}

/** The channel used last, or null when none was kept (or the copy cannot be read). */
export async function loadLastAccount(db: PennyPlanDb): Promise<string | null> {
  const value = await meta.get(db.sql, LAST_ACCOUNT_KEY);
  if (value === undefined) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === "string" && parsed !== "" ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * The kind of entry a category is for, as the phone remembers it, or undefined when the phone does not know (no list yet, or a
 * category it has not heard of). Read only; pass a transaction's handle when inside one. `createEntry` and `editEntry` use it so
 * an expense is never saved with an income category, a pair the server always refuses.
 */
export async function savedCategoryKind(q: Queryable, categoryId: string): Promise<SavedCategory["kind"] | undefined> {
  const list = parseList(await meta.get(q, CATEGORIES_KEY), isCategory, toCategory);
  return list?.find((c) => c.id === categoryId)?.kind;
}
