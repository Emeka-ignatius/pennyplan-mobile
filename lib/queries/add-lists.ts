import { useMemo } from "react";

import { useAccountNames, useCategoryNames, type AccountInfo, type CategoryInfo } from "./lookups";

/**
 * The two lists quick add and Home need to name things: categories (with their parent, for grouping) and the places money lives
 * (accounts). Both are views of the one canonical query each in `lib/queries/lookups.ts` (`keys.categories`, `keys.accounts`), which
 * also saves the names on the phone (`saveLookups`) and falls back to that copy with no signal. Nothing here fetches or stores.
 */

export type { AccountInfo, CategoryInfo };
export { lastAccountQuery, rememberAccount } from "./lookups";

/** Categories to pick from ("From my business" never offered), a name for any id, and whether the list has arrived. */
export function useCategories() {
  const { list, nameOf } = useCategoryNames();
  return useMemo(() => ({ list, nameOf, ready: list.length > 0 }), [list, nameOf]);
}

/** The places money lives that can be picked (archived ones left out). Labels only: PennyPlan never links or reads a bank. */
export function useAccountList(): AccountInfo[] {
  return useAccountNames().list;
}
