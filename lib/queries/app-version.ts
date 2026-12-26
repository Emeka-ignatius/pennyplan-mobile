import { useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";

import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

/**
 * GET /v1/app/version: is this app still able to talk to the API? Asked on every start, signed in or not (the route is
 * public). Wrapped once here.
 *   required   the hard "Update required" screen. The outbox is never touched: entries wait on the phone.
 *   available  a soft notice
 *   ok         nothing to say. A failure or no signal also lands here: the app must always open.
 */
export type AppVersion = components["schemas"]["AppVersionResponse"];
export type VersionAdvice = "required" | "available" | "ok";

const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

/** This build's version (app.json `version`), when it has the shape the API reads. */
export function currentAppVersion(): string | null {
  const version = Constants.expoConfig?.version ?? null;
  return version && VERSION.test(version) ? version : null;
}

/** Compares "1.4.2"-style versions (numbers, not text: 1.10.0 is newer than 1.9.0). */
export function compareVersions(a: string, b: string): number {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0) ? -1 : 1;
  return 0;
}

/** What to do with the answer (or with no answer). */
export function versionAdvice(answer: AppVersion | null | undefined, current: string | null): VersionAdvice {
  if (!answer) return "ok";
  if (answer.update === "required" || answer.update === "available") return answer.update;
  if (answer.update === "none") return "ok";
  // `update` is null when we could not send our version: compare here.
  if (!current) return "ok";
  if (compareVersions(current, answer.minimumVersion) < 0) return "required";
  if (compareVersions(current, answer.latestVersion) < 0) return "available";
  return "ok";
}

export async function fetchAppVersion(current: string | null = currentAppVersion()): Promise<AppVersion> {
  return unwrap(api.GET("/v1/app/version", { params: { query: current ? { platform: "android", current } : { platform: "android" } } }));
}

export const appVersionQuery = {
  queryKey: keys.appVersion,
  queryFn: () => fetchAppVersion(),
  retry: 1,
  staleTime: 5 * 60_000,
};

/** The advice for this start. While asking, or if asking failed, it is "ok" (never block the app on this call). */
export function useAppVersion(): { advice: VersionAdvice; storeUrl: string | null } {
  const query = useQuery(appVersionQuery);
  return { advice: versionAdvice(query.data, currentAppVersion()), storeUrl: query.data?.storeUrl ?? null };
}
