import { useQuery, type QueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import { BUSINESS_READ_LIMIT, resolveMyBusiness, type BusinessAnswer, type MyBusiness } from "@/components/business/business-logic";
import { requestSync } from "@/lib/auth/phone";
import { getUserId } from "@/lib/auth/session";
import type { components } from "@/lib/api/schema";
import type { BusinessSells } from "@/lib/business/business-sells";
import { createEntry, type NewEntry } from "@/lib/offline-sync/outbox";
import { getDb } from "@/lib/offline-sync/runtime";
import { readSells, saveBusiness, savedBusiness } from "@/lib/offline-sync/saved-business";
import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

import { useActivityEntries } from "./activity";
import { businessStateQuery, useBusinessState, type BusinessState } from "./onboarding";

/**
 * Business mode's reads and writes, each wrapped once (the web's `lib/queries/business.ts`, same keys, same shapes).
 *
 * - GET /v1/business is the setup screens' `useBusinessState()` (lib/queries/onboarding.ts, `keys.business`, `{ available,
 *   business }`), reused here so every screen shares one cache.
 * - The business numbers are worked out ON THE PHONE from its business entries with the shared maths, as the web does
 *   (`useBusinessEntries` reads the diary through `keys.activityEntries("business", …)`, under `derived`, so a sync refreshes it).
 *   The web wraps GET /v1/business/summary and /entries but no screen uses them; nor do these.
 * - Every business entry goes into the outbox (`saveBusinessEntry`: both business fields set, client UUID, on the phone before
 *   any network call), then `requestSync()`.
 * - Writes are plain functions, never `useMutation` (a mutation started with no signal waits silently).
 */
/*
 * What the business sells (`sells`, owner decision 29 Dec 2026): required when a business is set up (the API answers 400 without it),
 * changeable but never cleared afterwards (null is refused), null in the answer for a business set up before it was asked.
 */
export type Business = components["schemas"]["BusinessResponse"];
export type NewBusiness = components["schemas"]["CreateBusinessRequest"];
export type BusinessChanges = components["schemas"]["UpdateBusinessRequest"];

/** What a business sells, from the server's answer (or null: not said yet). Guarded, so an unknown value never reaches a screen. */
export const sellsOf = (business: Pick<Business, "sells"> | null | undefined): BusinessSells | null => readSells(business?.sells);
export type BusinessStatementRequest = components["schemas"]["StatementRequestBody"];
export type StatementResult = components["schemas"]["BusinessStatementResponse"];
export { businessStateQuery, useBusinessState, type BusinessState };

/** POST /v1/business: turn Business mode on (what it sells is required). The answer goes into `keys.business` at once. */
export async function createBusiness(queryClient: QueryClient, body: NewBusiness): Promise<Business> {
  if (!body.sells) throw new Error("A business needs what it sells (Other when none fits).");
  const business = await unwrap(api.POST("/v1/business", { body }));
  queryClient.setQueryData<BusinessState>(keys.business, { available: true, business });
  return business;
}

/** PATCH /v1/business: rename, change the start day, opening cash or what it sells, or turn it off and on (`paused`). Entries are always kept. */
export async function updateBusiness(queryClient: QueryClient, body: BusinessChanges): Promise<Business> {
  const business = await unwrap(api.PATCH("/v1/business", { body }));
  queryClient.setQueryData<BusinessState>(keys.business, { available: true, business });
  void queryClient.invalidateQueries({ queryKey: keys.derived });
  return business;
}

/** POST /v1/business/statements: the business's PDF for a period, emailed to the address on the account. There is no download. */
export const requestBusinessStatement = (body: BusinessStatementRequest): Promise<StatementResult> => unwrap(api.POST("/v1/business/statements", { body }));

/** What the phone last heard about the business (never another person's: `saveBusiness` checks the owner). */
export const savedBusinessQuery = {
  queryKey: keys.savedBusiness,
  queryFn: async (): Promise<BusinessAnswer> => savedBusiness(await getDb()),
  networkMode: "always" as const,
  staleTime: Infinity,
  retry: false,
};

const toKnown = (b: Business | null) => (b ? { name: b.name, startedOn: b.startedOn, openingCashKobo: b.openingCashKobo, paused: b.paused, sells: sellsOf(b) } : null);

/**
 * The business for the business screens (the web's `useMyBusiness`): the server's answer, remembered on the phone for the person it
 * belongs to, or the phone's memory when the server could not be asked. See `resolveMyBusiness`.
 */
export function useMyBusiness(): MyBusiness {
  const query = useBusinessState();
  const saved = useQuery(savedBusinessQuery);
  const answer = query.data;
  useEffect(() => {
    const userId = getUserId();
    if (!answer || !userId) return;
    void getDb()
      .then((db) => saveBusiness(db, userId, toKnown(answer.business)))
      .catch(() => undefined); // not remembered this time; the next answer tries again
  }, [answer]);
  const fromServer: BusinessAnswer | undefined = answer ? { business: toKnown(answer.business) } : undefined;
  // No signal pauses the read (it never fails), so a paused first read counts as "could not ask": the phone's memory answers.
  const couldNotAsk = query.isError || (query.isPending && query.fetchStatus === "paused");
  const status = resolveMyBusiness({ answer: fromServer, failed: couldNotAsk, saved: saved.isSuccess ? saved.data : undefined });
  // A stable object while nothing changed, so screens can depend on it.
  const same = `${status.status}|${"business" in status ? JSON.stringify(status.business) : ""}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `same` says when `status` changed
  return useMemo(() => status, [same]);
}

/** The business entries held on this phone, newest first (deleted ones left out), re-read after every save and sync. */
export const useBusinessEntries = () => useActivityEntries("business", BUSINESS_READ_LIMIT);

/**
 * Saves a business entry on the phone AND queues it (one transaction, client UUID made first), then asks for a send. Throws when the
 * diary refuses it (the screen keeps what was typed). The entry must carry its business kind; the outbox checks both fields.
 */
export async function saveBusinessEntry(entry: NewEntry) {
  if (!entry.businessKind) throw new Error("A business entry needs its kind.");
  const saved = await createEntry(await getDb(), { ...entry, businessCategory: entry.businessKind === "COST" ? (entry.businessCategory ?? null) : null });
  void requestSync();
  return saved;
}
