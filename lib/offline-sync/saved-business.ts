import { isBusinessSells, type BusinessSells } from "@/lib/business/business-sells";

import { meta, type PennyPlanDb } from "./db";

const KEY = "business";
const OWNER_KEY = "ownerId";

/** What the phone remembers about the person's business, so the business screens open with no signal. The same fields the API gives. */
export interface SavedBusiness {
  name: string;
  /** a calendar day, "2026-09-01" */
  startedOn: string;
  openingCashKobo: number | null;
  /** Business mode turned off: the entries are kept, the screens are hidden */
  paused: boolean;
  /** what the business sells (the Add sheet's sale suggestions); null for a business set up before it was asked */
  sells: BusinessSells | null;
}

/** `sells` as the API (or an older saved row) gives it: one of the seven, or null for anything else. */
export const readSells = (value: unknown): BusinessSells | null => (isBusinessSells(value) ? value : null);

/** What was last heard: a business, or "this person has none". Nothing at all (null) means the phone has not been told yet. */
export type SavedBusinessAnswer = { business: SavedBusiness | null } | null;

/**
 * Remembers the last answer from the server about the person's business (one `meta` row, no schema change). Only the person's own
 * details are kept, never another person's: a row is written only for the person this phone belongs to (binding the phone to them
 * if nobody has it yet), and `clearLocalData` and `switchOwner` clear and park it with the rest of the diary.
 */
export async function saveBusiness(db: PennyPlanDb, userId: string, business: SavedBusiness | null): Promise<void> {
  await db.transaction(async (tx) => {
    const owner = await meta.get(tx, OWNER_KEY);
    if (owner === undefined) await meta.put(tx, OWNER_KEY, userId);
    else if (owner !== userId) return; // never overwrite another person's details
    await meta.put(tx, KEY, JSON.stringify({ business }));
  });
}

export async function savedBusiness(db: PennyPlanDb): Promise<SavedBusinessAnswer> {
  const value = await meta.get(db.sql, KEY);
  if (value === undefined) return null;
  try {
    const parsed = JSON.parse(value) as { business?: Partial<SavedBusiness> | null };
    const b = parsed.business;
    if (b === null) return { business: null };
    if (!b || typeof b.name !== "string" || typeof b.startedOn !== "string") return null;
    return { business: { name: b.name, startedOn: b.startedOn, openingCashKobo: typeof b.openingCashKobo === "number" ? b.openingCashKobo : null, paused: b.paused === true, sells: readSells(b.sells) } };
  } catch {
    return null; // an unreadable row is the same as never having been told
  }
}
