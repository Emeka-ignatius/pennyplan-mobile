import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

/**
 * Insights reads the numbers the API works out (weeks Monday to Sunday, days in the person's own time zone), under the
 * `derived` key as on the web, so one `invalidateQueries({ queryKey: keys.derived })` after a sync refreshes them.
 *
 * Retries follow the app's QueryClient (none with no signal or on a 4xx), so no query here sets its own.
 *
 * Overlap note: the Home agent may add `lib/queries/derived.ts` with the same summary read; these share the web's names
 * and keys (`keys.summary(period)`), so merging is a move, not a change.
 */
export type SummaryPeriod = "today" | "week" | "month" | "last_week" | "last_month";

/** GET /v1/insights/summary?period=...: totals, the period before, top categories and a bar per day. */
export const summaryQuery = (period: SummaryPeriod) => ({
  queryKey: keys.summary(period),
  queryFn: () => unwrap(api.GET("/v1/insights/summary", { params: { query: { period } } })),
  staleTime: 60_000,
});

export const useSummary = (period: SummaryPeriod) => useQuery(summaryQuery(period));

/** GET /v1/insights/weekly: the weekly digest (summary, pattern, tip) in the person's language. Insights shows only its tip. */
export const weeklyDigestQuery = {
  queryKey: keys.weeklyDigest,
  queryFn: () => unwrap(api.GET("/v1/insights/weekly")),
  staleTime: 10 * 60_000,
};

export const useWeeklyDigest = ({ enabled = true }: { enabled?: boolean } = {}) => useQuery({ ...weeklyDigestQuery, enabled });
