import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

/**
 * The numbers Home shows that the API works out from entries. All sit under the `derived` key, so one
 * `invalidateQueries({ queryKey: keys.derived })` after a sync refreshes them (as on the web).
 */

/** GET /v1/budgets/safe-to-spend: what is safe to spend today, and what it is based on. */
export const safeToSpendQuery = {
  queryKey: keys.safeToSpend,
  queryFn: () => unwrap(api.GET("/v1/budgets/safe-to-spend")),
  retry: 1,
  staleTime: 60_000,
};
export const useSafeToSpend = () => useQuery(safeToSpendQuery);

/** GET /v1/budgets: the person's budgets with spent and remaining (Home reads the overall one for the ring). */
export const budgetsQuery = {
  queryKey: keys.budgets,
  queryFn: () => unwrap(api.GET("/v1/budgets")),
  retry: 1,
  staleTime: 60_000,
};
export const useBudgets = () => useQuery(budgetsQuery);

/** GET /v1/habits: the logging streak and this week's days. */
export const habitsQuery = {
  queryKey: keys.habits,
  queryFn: () => unwrap(api.GET("/v1/habits")),
  retry: 1,
  staleTime: 60_000,
};
export const useHabits = () => useQuery(habitsQuery);
