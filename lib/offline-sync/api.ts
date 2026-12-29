import { api, ApiProblem, unwrap } from "@/lib/query/api";

import type { OutboxError, ServerDebt } from "./db";
import type { FetchChanges } from "./pull";
import { readSells, type SavedBusiness } from "./saved-business";
import type { DebtSyncResult, SendDebtsFn, SendFn, SyncResult } from "./sync";

/**
 * The outbox's only doors to the API, all through the shared client (`lib/query/api.ts`) and its `unwrap()`. A request that never
 * reaches the server becomes an `ApiProblem` with `offline: true`, which the senders turn into a THROW (the engine reads that as
 * "offline"); every answer, good or bad, comes back as a status the engine understands. The same contract as the web's senders.
 */
const asResponse = (problem: unknown): { status: number; error?: OutboxError } => {
  if (problem instanceof ApiProblem) {
    if (problem.offline) throw problem;
    return { status: problem.status, error: problem.code ? { code: problem.code, message: problem.message, details: problem.details } : undefined };
  }
  throw problem; // not an answer from the server: treat as no connection
};

/** POST /v1/entries/sync */
export const sendEntries: SendFn = async (entries) => {
  try {
    const data = await unwrap(api.POST("/v1/entries/sync", { body: { entries } }));
    return { status: 200, results: data.results as SyncResult[] };
  } catch (problem) {
    return asResponse(problem);
  }
};

/** POST /v1/debts/sync: the debt twin, the same rules. */
export const sendDebts: SendDebtsFn = async (items) => {
  try {
    const data = await unwrap(api.POST("/v1/debts/sync", { body: { items } }));
    return { status: 200, results: data.results as DebtSyncResult[] };
  } catch (problem) {
    return asResponse(problem);
  }
};

/** GET /v1/entries/changes: one page of what changed, oldest change first, deletions included. */
export const fetchEntryChanges: FetchChanges = (query) => unwrap(api.GET("/v1/entries/changes", { params: { query } }));

/** GET /v1/debts: every debt that is not deleted, used to fill a new phone. */
export const fetchDebts = async (): Promise<ServerDebt[]> => (await unwrap(api.GET("/v1/debts"))).items;

/**
 * GET /v1/business: the person's business, or null when they have none (404). Throws an ApiProblem otherwise (offline, signed out),
 * so the phone keeps what it remembered.
 */
export const fetchBusiness = async (): Promise<SavedBusiness | null> => {
  try {
    const b = await unwrap(api.GET("/v1/business"));
    return { name: b.name, startedOn: b.startedOn, openingCashKobo: b.openingCashKobo, paused: b.paused, sells: readSells(b.sells) };
  } catch (problem) {
    if (problem instanceof ApiProblem && problem.status === 404) return null;
    throw problem;
  }
};
