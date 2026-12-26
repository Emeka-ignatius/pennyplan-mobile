import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import type { components } from "@/lib/api/schema";
import { FROM_MY_BUSINESS_CATEGORY_ID } from "@/lib/business/business-fields";
import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

/**
 * Budgets' API doors, each wrapped once (the same calls as the web's lib/queries/budgets.ts). Budgets are NOT entries: the API
 * works out spent and left from the entries it has, so they are read and changed straight on the API, as the web does, never
 * through the outbox. Reading or changing a budget needs a connection; logging never does. Retries follow the app's QueryClient
 * (none with no signal or on a 4xx), not the web's `retry: 1`.
 */
export type Budget = components["schemas"]["BudgetResponse"];
export type BudgetPeriod = Budget["period"];
export type ApiCategory = components["schemas"]["CategoryResponse"];

export const budgetsQuery = {
  queryKey: keys.budgets,
  queryFn: () => unwrap(api.GET("/v1/budgets")),
  staleTime: 60_000,
};

/** GET /v1/budgets: the person's budgets with spent, left and status. */
export const useBudgets = () => useQuery(budgetsQuery);

/** POST /v1/budgets: a budget for all spending (no category) or one category, per week or month. */
export const createBudget = (body: { categoryId: string | null; period: BudgetPeriod; amountKobo: number }) => unwrap(api.POST("/v1/budgets", { body }));

/** PATCH /v1/budgets/{id}: change a budget's amount. Its category and period stay as they were. */
export const updateBudget = (id: string, amountKobo: number) => unwrap(api.PATCH("/v1/budgets/{id}", { params: { path: { id } }, body: { amountKobo } }));

/** DELETE /v1/budgets/{id}: remove a budget. Safe to repeat. */
export const archiveBudget = (id: string) => unwrap(api.DELETE("/v1/budgets/{id}", { params: { path: { id } } }));

/** GET /v1/categories as the API sends it (the web's `keys.categoryList`), so the picker can keep only top-level ones. */
export const categoryListQuery = {
  queryKey: keys.categoryList,
  queryFn: () => unwrap(api.GET("/v1/categories")),
  staleTime: 5 * 60_000,
};

/** The categories a budget can be for: top-level spending ones (a budget includes everything under it), as on the web. */
export function useBudgetCategories() {
  const query = useQuery(categoryListQuery);
  const list = useMemo(() => (query.data ?? []).filter((c) => c.kind === "EXPENSE" && c.parentId === null && c.id !== FROM_MY_BUSINESS_CATEGORY_ID), [query.data]);
  return { list, ready: query.isSuccess };
}
