import { api, unwrap } from "@/lib/query/api";
import { downloadFile } from "@/lib/query/download";

/** The exact words the API needs before it removes an account (as the web's `DELETE_PHRASE`). */
export const DELETE_PHRASE = "DELETE MY ACCOUNT";

/** Typed words match the phrase (spaces at the ends forgiven, capitals not: the API compares exactly). */
export const phraseMatches = (typed: string): boolean => typed.trim() === DELETE_PHRASE;

/** GET /v1/me/export?format=csv: the person's entries as a spreadsheet (amounts in naira). */
export const downloadEntriesCsv = () => downloadFile("/v1/me/export?format=csv");

/** GET /v1/me/export?format=json: everything PennyPlan holds about the person, to keep. */
export const downloadFullCopy = () => downloadFile("/v1/me/export?format=json");

/**
 * DELETE /v1/me: removes the person and all their data on the server, all at once or not at all. Only the exact phrase
 * is ever sent, so nothing happens by accident. What happens on the phone afterwards is `deleteAccount` in
 * components/settings/delete-account.ts.
 */
export const deleteMyAccount = () => unwrap(api.DELETE("/v1/me", { body: { confirmation: DELETE_PHRASE } }));
