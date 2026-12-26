import { meta, type PennyPlanDb, type ServerEntry } from "./db";
import { mergeServerEntries } from "./hydrate";

/** One page of "what changed", oldest change first. In the app it is `GET /v1/entries/changes` (api.ts here); tests plug in a fake. */
export type FetchChanges = (query: { since?: string; cursor?: string; limit: number }) => Promise<{ items: ServerEntry[]; nextCursor: string | null }>;

export const PULLED_UNTIL_KEY = "entriesPulledUntil";
/** Asked again from a little before the last change seen, in case one that was being saved at that moment was missed. Re-reading is harmless. */
const OVERLAP_MS = 5 * 60_000;
const PAGE = 100;
/** A safety net against a loop that never ends. A longer diary carries on from where it stopped next time. */
const MAX_PAGES = 50;

/**
 * Brings onto this phone everything that changed on the server since the last time: entries logged on WhatsApp or another phone,
 * edits, and deletions. It goes by WHEN something changed, not by the day the money moved, so a receipt dated last month arrives
 * like any other. The first time (or after the phone is cleared) that is the whole diary. How far it got is remembered after each
 * page, so a dropped connection resumes. Returns how many entries changed; throws when the server cannot be reached, leaving what it
 * already merged in place.
 */
export async function pullChanges(db: PennyPlanDb, fetchPage: FetchChanges): Promise<number> {
  const mark = await meta.get(db.sql, PULLED_UNTIL_KEY);
  const since = mark ? new Date(Date.parse(mark) - OVERLAP_MS).toISOString() : undefined;
  let cursor: string | undefined;
  let changed = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await fetchPage({ limit: PAGE, ...(since && { since }), ...(cursor && { cursor }) });
    changed += await mergeServerEntries(db, result.items);
    const last = result.items.at(-1);
    if (last) await meta.put(db.sql, PULLED_UNTIL_KEY, new Date(last.updatedAt).toISOString());
    if (!result.nextCursor) break;
    cursor = result.nextCursor;
  }
  return changed;
}
