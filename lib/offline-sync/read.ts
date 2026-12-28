import { entries, type LocalEntry, type PennyPlanDb } from "./db";
import { scopeSql, type EntryScope } from "./outbox";

/**
 * Reading the diary for screens, so a screen never writes SQL. Every list leaves out deleted entries and takes a scope ("personal"
 * by default, so a personal screen never shows business money). `recentEntries` and `outboxCounts` live in `outbox.ts`, and debts
 * with their worked-out figures in `debts.ts` (`listDebts`, `getDebtView`), as on the web.
 */

/** One entry by id, deleted or not (a sheet opened from a link), or null. */
export async function getEntry(db: PennyPlanDb, id: string): Promise<LocalEntry | null> {
  return (await entries.get(db.sql, id)) ?? null;
}

/** The moments a person's local day starts and ends, as stored ("2026-12-26" in the phone's time zone). */
export function dayBounds(day: string): { from: string; to: string } {
  const [y, m, d] = day.split("-").map(Number);
  return { from: new Date(y, m - 1, d).toISOString(), to: new Date(y, m - 1, d + 1).toISOString() };
}

/** The entries of one local day ("2026-12-26"), newest first. */
export async function entriesOnDay(db: PennyPlanDb, day: string, scope: EntryScope = "personal"): Promise<LocalEntry[]> {
  const { from, to } = dayBounds(day);
  return entriesBetween(db, from, to, scope);
}

/** The entries from `from` (included) to `to` (left out), ISO moments, newest first. For a week, a month, or a report range. */
export async function entriesBetween(db: PennyPlanDb, from: string, to: string, scope: EntryScope = "personal"): Promise<LocalEntry[]> {
  return entries.where(db.sql, `WHERE deleted = 0 AND ${scopeSql(scope)} AND occurred_at >= ? AND occurred_at < ? ORDER BY occurred_at DESC, id DESC`, [from, to]);
}

/** Entries older than one already shown ("load older"), newest first. */
export async function entriesBefore(db: PennyPlanDb, before: string, limit = 50, scope: EntryScope = "personal"): Promise<LocalEntry[]> {
  return entries.where(db.sql, `WHERE deleted = 0 AND ${scopeSql(scope)} AND occurred_at < ? ORDER BY occurred_at DESC, id DESC LIMIT ?`, [before, limit]);
}

/** True while a change to this entry is still waiting or was refused (for the "waiting to send" mark on a row). */
export async function isWaiting(db: PennyPlanDb, entryId: string): Promise<boolean> {
  return ((await db.sql.first<{ n: number }>(`SELECT COUNT(*) AS n FROM outbox WHERE entry_id = ?`, [entryId]))?.n ?? 0) > 0;
}

/** Everything waiting or refused, oldest first, for the "On this phone" screen: what it is about, and the refused reason. */
export interface WaitingItem {
  queue: "entry" | "debt";
  seq: number;
  /** the entry, debt or "borrowed more" this change is about */
  id: string;
  status: "pending" | "rejected";
  createdAt: string;
  attempts: number;
  /** the server's code when it refused it; the screen picks its own words */
  errorCode: string | null;
  /** the server's detail lines when it refused it, ONLY so the screen can pick the right words of its own (never shown) */
  errorDetails: string[];
}

export async function waitingItems(db: PennyPlanDb): Promise<WaitingItem[]> {
  type Row = { queue: "entry" | "debt"; seq: number; id: string; status: "pending" | "rejected"; created_at: string; attempts: number; error: string | null };
  const rows = await db.sql.all<Row>(
    `SELECT 'debt' AS queue, seq, item_id AS id, status, created_at, attempts, error FROM debt_outbox
     UNION ALL
     SELECT 'entry' AS queue, seq, entry_id AS id, status, created_at, attempts, error FROM outbox
     ORDER BY created_at, queue, seq`,
  );
  return rows.map((r) => {
    let errorCode: string | null = null;
    let errorDetails: string[] = [];
    try {
      const error = r.error ? (JSON.parse(r.error) as { code?: string; details?: unknown }) : null;
      errorCode = error?.code ?? null;
      errorDetails = Array.isArray(error?.details) ? error.details.map(String) : typeof error?.details === "string" ? [error.details] : [];
    } catch {
      errorCode = null;
    }
    return { queue: r.queue, seq: r.seq, id: r.id, status: r.status, createdAt: r.created_at, attempts: r.attempts, errorCode, errorDetails };
  });
}
