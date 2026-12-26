import { useQuery } from "@tanstack/react-query";

import type { components } from "@/lib/api/schema";
import { ApiProblem, api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

/**
 * The API calls first-run setup and the Home tour make, each wrapped once (the same calls as the web's onboarding flow,
 * `penny-plan/app/app/onboarding`). Writes are plain functions, never `useMutation`: a mutation started with no signal
 * waits silently, and setup must say at once that it needs a connection.
 *
 * Setup deliberately does NOT put its PATCH /v1/me answers into `keys.me` (the gate reads it): saving "how money comes
 * in" ends setup on the server, but the person still has the first-spend screen to see. `finishSetup` refreshes
 * `keys.me` at the very end, and the gate moves to the tabs by itself.
 */
export type Me = components["schemas"]["MeResponse"];
export type MeChanges = components["schemas"]["UpdateMeRequest"];
export type Account = components["schemas"]["AccountResponse"];
export type NewAccount = components["schemas"]["CreateAccountRequest"];
export type Business = components["schemas"]["BusinessResponse"];

/** PATCH /v1/me: name, language, what they use PennyPlan for, how money comes in, or "setup is finished" (`onboarded: true`). */
export const saveMe = (changes: MeChanges): Promise<Me> => unwrap(api.PATCH("/v1/me", { body: changes }));

/** PATCH /v1/me with only the guided tours already seen (this REPLACES the list). */
export const saveToursSeen = (toursSeen: string[]): Promise<Me> => unwrap(api.PATCH("/v1/me", { body: { toursSeen } }));

/** GET /v1/accounts: the places this person already has, read fresh before creating any (so a retry never duplicates). */
export const listAccounts = (): Promise<Account[]> => unwrap(api.GET("/v1/accounts"));

/** POST /v1/accounts: one place money lives (a label for tagging spends; PennyPlan never connects to it). */
export const createAccount = (body: NewAccount): Promise<Account> => unwrap(api.POST("/v1/accounts", { body }));

/** POST /v1/capture/text: how the API reads typed words ("airtime 500") as a draft entry. Nothing is saved. */
export const readText = (text: string) => unwrap(api.POST("/v1/capture/text", { body: { text } }));

/** POST /v1/capture/{id}/confirm: tell the server which entry a draft became, so the reader learns. Safe to repeat. */
export const confirmCapture = (captureId: string, entryId: string) => unwrap(api.POST("/v1/capture/{id}/confirm", { params: { path: { id: captureId } }, body: { entryId } }));

/**
 * GET /v1/business as one answer (the web's `useBusiness`, same key and same shape, so the Business agent's screens
 * share the cache). 404 with `details.reason: "NOT_TURNED_ON"`: available, never turned on. Any other 404: Business mode
 * is not available on this server, so nobody is asked what they use PennyPlan for.
 */
export interface BusinessState {
  /** false while the server has Business mode switched off: show no business choice at all */
  available: boolean;
  /** the person's business, or null when they never turned it on */
  business: Business | null;
}

export async function fetchBusinessState(): Promise<BusinessState> {
  try {
    return { available: true, business: await unwrap(api.GET("/v1/business")) };
  } catch (error) {
    if (error instanceof ApiProblem && error.status === 404) {
      const reason = (error.details as { reason?: string } | undefined)?.reason;
      return { available: reason === "NOT_TURNED_ON", business: null };
    }
    throw error;
  }
}

export const businessStateQuery = { queryKey: keys.business, queryFn: fetchBusinessState, retry: 1, staleTime: 5 * 60_000 };
export const useBusinessState = () => useQuery(businessStateQuery);

/** GET /v1/whatsapp/link: only to say "Next time you can send this on WhatsApp too" when WhatsApp is set up and not linked yet. */
export const whatsappLinkQuery = { queryKey: keys.whatsapp, queryFn: () => unwrap(api.GET("/v1/whatsapp/link")), retry: 1 };
export const useWhatsAppLink = () => useQuery(whatsappLinkQuery);
