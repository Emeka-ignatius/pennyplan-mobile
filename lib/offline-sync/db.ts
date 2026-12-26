import type { components } from "@/lib/api/schema";
import type { BusinessCategory, BusinessKind } from "@/lib/business/business-fields";

import { migrate, MIGRATIONS, type Migration } from "./schema";
import { SqlDb, type Queryable, type SqlDriver, type SqlValue } from "./sql";

/** The entry as the API's sync endpoint wants it. Generated from the API contract, never hand-written. */
export type SyncPayload = components["schemas"]["SyncEntryRequest"];
export type ServerEntry = components["schemas"]["EntryResponse"];

/** What the API's debt sync wants: a debt, or a "borrowed more" row. Generated from the contract, never hand-written. */
export type DebtSyncItem = components["schemas"]["SyncDebtItemRequest"] | components["schemas"]["SyncIncreaseItemRequest"];
export type ServerDebt = components["schemas"]["DebtViewResponse"];
export type ServerDebtRow = components["schemas"]["DebtResponse"];
export type ServerIncrease = components["schemas"]["DebtIncreaseResponse"];

export type EntrySource = "MANUAL" | "WHATSAPP" | "VOICE" | "ALERT" | "RECEIPT";

/** What the app shows. Saved on the phone first, so it works with no signal. The same shape as the web's. */
export interface LocalEntry {
  id: string;
  type: "EXPENSE" | "INCOME";
  amountKobo: number;
  categoryId: string | null;
  accountId: string | null;
  /** an ISO moment, "2026-12-26T09:30:00.000Z" */
  occurredAt: string;
  note: string | null;
  counterparty: string | null;
  source: EntrySource;
  confidence: number | null;
  /** The debt this entry repays, or null. A linked expense always has the debt repayment category. */
  debtId?: string | null;
  /** Set only on a business entry. The kind decides money in or out; a business COST also has a category. */
  businessKind?: BusinessKind | null;
  businessCategory?: BusinessCategory | null;
  /** when this phone last edited it: drives last-write-wins on the server */
  clientUpdatedAt: string;
  deleted: boolean;
  /** false while a change to this entry is still waiting in the outbox */
  synced: boolean;
}

export interface OutboxError {
  code: string;
  message: string;
  details?: unknown;
}

/**
 * One change waiting to reach the server. An item is removed ONLY after the server has said it has it. A "rejected" item stays,
 * with its error, so the person can see and fix it; it is never dropped silently.
 */
export interface OutboxItem {
  seq?: number;
  entryId: string;
  payload: SyncPayload;
  createdAt: string;
  status: "pending" | "rejected";
  attempts: number;
  error?: OutboxError;
}

/** A debt, as saved on this phone. Only what was typed is stored: what is left, and the status, are worked out. */
export interface LocalDebt {
  id: string;
  direction: "I_OWE" | "OWED_TO_ME";
  personName: string;
  initialKobo: number;
  /** a calendar day, "2026-12-01" */
  dueOn: string | null;
  note: string | null;
  forgivenAt: string | null;
  celebratedAt: string | null;
  clientUpdatedAt: string;
  deleted: boolean;
  synced: boolean;
}

/** "Borrowed more". Append-only, so two phones adding at once both count. */
export interface LocalIncrease {
  id: string;
  debtId: string;
  amountKobo: number;
  /** a calendar day */
  addedOn: string;
  note: string | null;
  clientUpdatedAt: string;
  deleted: boolean;
  synced: boolean;
}

/** One debt change waiting to reach the server. Same rules as the entry outbox. */
export interface DebtOutboxItem {
  seq?: number;
  itemId: string;
  payload: DebtSyncItem;
  createdAt: string;
  status: "pending" | "rejected";
  attempts: number;
  error?: OutboxError;
}

export interface MetaRow {
  key: string;
  value: string;
}

/** The name of the phone's own diary file. Parked diaries are `pennyplan-parked-<their id>` (owner.ts). */
export const MAIN_DB = "pennyplan";

/**
 * One diary file on the phone: entries, the two outboxes, debts and the meta rows. Every function in this module takes it; screens
 * never write SQL (they use the reading functions in `read.ts`, `outbox.ts` and `debts.ts`).
 */
export class PennyPlanDb {
  private constructor(
    readonly name: string,
    readonly sql: SqlDb,
    readonly driver: SqlDriver,
  ) {}

  /**
   * Opens (or creates) a diary file and brings its format up to date. Durability first: the write-ahead log with `synchronous=FULL`
   * means a committed change survives a force-quit AND the phone losing power.
   */
  static async open(driver: SqlDriver, name: string = MAIN_DB, steps: readonly Migration[] = MIGRATIONS): Promise<PennyPlanDb> {
    const sql = new SqlDb(await driver.open(name));
    try {
      await sql.exec("PRAGMA journal_mode = WAL");
      await sql.exec("PRAGMA synchronous = FULL");
      await migrate(sql, steps); // (steps: only tests pass their own, to prove a future step carries every row)
    } catch (error) {
      await sql.close().catch(() => undefined);
      throw error;
    }
    return new PennyPlanDb(name, sql, driver);
  }

  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
    return this.sql.transaction(fn);
  }

  close(): Promise<void> {
    return this.sql.close();
  }
}

// ------------------------------------------------------------------------------------------------ rows <-> objects

type Row = Record<string, SqlValue>;
const str = (v: SqlValue) => (v === null ? null : String(v));
const bool = (v: SqlValue) => v === 1 || v === "1";

const parseJson = <T>(v: SqlValue): T | undefined => {
  if (v === null || v === "") return undefined;
  try {
    return JSON.parse(String(v)) as T;
  } catch {
    return undefined;
  }
};

export const entryFromRow = (r: Row): LocalEntry => ({
  id: String(r.id),
  type: r.type as LocalEntry["type"],
  amountKobo: Number(r.amount_kobo),
  categoryId: str(r.category_id),
  accountId: str(r.account_id),
  occurredAt: String(r.occurred_at),
  note: str(r.note),
  counterparty: str(r.counterparty),
  source: r.source as EntrySource,
  confidence: r.confidence === null ? null : Number(r.confidence),
  debtId: str(r.debt_id),
  businessKind: str(r.business_kind) as BusinessKind | null,
  businessCategory: str(r.business_category) as BusinessCategory | null,
  clientUpdatedAt: String(r.client_updated_at),
  deleted: bool(r.deleted),
  synced: bool(r.synced),
});

const ENTRY_COLUMNS =
  "id, type, amount_kobo, category_id, account_id, occurred_at, note, counterparty, source, confidence, debt_id, business_kind, business_category, client_updated_at, deleted, synced";

const entryParams = (e: LocalEntry): SqlValue[] => [
  e.id,
  e.type,
  e.amountKobo,
  e.categoryId,
  e.accountId,
  e.occurredAt,
  e.note,
  e.counterparty,
  e.source,
  e.confidence,
  e.debtId ?? null,
  e.businessKind ?? null,
  e.businessCategory ?? null,
  e.clientUpdatedAt,
  e.deleted ? 1 : 0,
  e.synced ? 1 : 0,
];

const outboxFromRow = (r: Row): OutboxItem => ({
  seq: Number(r.seq),
  entryId: String(r.entry_id),
  payload: parseJson<SyncPayload>(r.payload) as SyncPayload,
  createdAt: String(r.created_at),
  status: r.status as OutboxItem["status"],
  attempts: Number(r.attempts),
  ...(r.error !== null && { error: parseJson<OutboxError>(r.error) }),
});

const debtOutboxFromRow = (r: Row): DebtOutboxItem => ({
  seq: Number(r.seq),
  itemId: String(r.item_id),
  payload: parseJson<DebtSyncItem>(r.payload) as DebtSyncItem,
  createdAt: String(r.created_at),
  status: r.status as DebtOutboxItem["status"],
  attempts: Number(r.attempts),
  ...(r.error !== null && { error: parseJson<OutboxError>(r.error) }),
});

const debtFromRow = (r: Row): LocalDebt => ({
  id: String(r.id),
  direction: r.direction as LocalDebt["direction"],
  personName: String(r.person_name),
  initialKobo: Number(r.initial_kobo),
  dueOn: str(r.due_on),
  note: str(r.note),
  forgivenAt: str(r.forgiven_at),
  celebratedAt: str(r.celebrated_at),
  clientUpdatedAt: String(r.client_updated_at),
  deleted: bool(r.deleted),
  synced: bool(r.synced),
});

const increaseFromRow = (r: Row): LocalIncrease => ({
  id: String(r.id),
  debtId: String(r.debt_id),
  amountKobo: Number(r.amount_kobo),
  addedOn: String(r.added_on),
  note: str(r.note),
  clientUpdatedAt: String(r.client_updated_at),
  deleted: bool(r.deleted),
  synced: bool(r.synced),
});

// ------------------------------------------------------------------------------------------------ the tables
// Small, explicit helpers, one per thing the module does. Each takes a `Queryable`: the database, or a transaction's handle.

export const entries = {
  async get(q: Queryable, id: string): Promise<LocalEntry | undefined> {
    const row = await q.first<Row>(`SELECT * FROM entries WHERE id = ?`, [id]);
    return row ? entryFromRow(row) : undefined;
  },
  /** Fails if the id is already there (a new entry must be new). */
  async add(q: Queryable, e: LocalEntry): Promise<void> {
    await q.run(`INSERT INTO entries (${ENTRY_COLUMNS}) VALUES (${ENTRY_COLUMNS.split(",").map(() => "?").join(", ")})`, entryParams(e));
  },
  async put(q: Queryable, e: LocalEntry): Promise<void> {
    await q.run(`INSERT OR REPLACE INTO entries (${ENTRY_COLUMNS}) VALUES (${ENTRY_COLUMNS.split(",").map(() => "?").join(", ")})`, entryParams(e));
  },
  async where(q: Queryable, clause: string, params: SqlValue[] = []): Promise<LocalEntry[]> {
    return (await q.all<Row>(`SELECT * FROM entries ${clause}`, params)).map(entryFromRow);
  },
  async count(q: Queryable): Promise<number> {
    return (await q.first<{ n: number }>(`SELECT COUNT(*) AS n FROM entries`))?.n ?? 0;
  },
};

export const outbox = {
  async add(q: Queryable, item: OutboxItem): Promise<number> {
    const r = await q.run(`INSERT INTO outbox (entry_id, payload, created_at, status, attempts, error) VALUES (?, ?, ?, ?, ?, ?)`, [
      item.entryId,
      JSON.stringify(item.payload),
      item.createdAt,
      item.status,
      item.attempts,
      item.error ? JSON.stringify(item.error) : null,
    ]);
    return r.lastInsertRowId;
  },
  /** Oldest first: an entry's edits and its deletion must reach the server in the order they happened. */
  async all(q: Queryable, status?: OutboxItem["status"]): Promise<OutboxItem[]> {
    const rows = status ? await q.all<Row>(`SELECT * FROM outbox WHERE status = ? ORDER BY seq`, [status]) : await q.all<Row>(`SELECT * FROM outbox ORDER BY seq`);
    return rows.map(outboxFromRow);
  },
  async count(q: Queryable, status?: OutboxItem["status"]): Promise<number> {
    const row = status ? await q.first<{ n: number }>(`SELECT COUNT(*) AS n FROM outbox WHERE status = ?`, [status]) : await q.first<{ n: number }>(`SELECT COUNT(*) AS n FROM outbox`);
    return row?.n ?? 0;
  },
  async countFor(q: Queryable, entryId: string, status?: OutboxItem["status"]): Promise<number> {
    const row = status
      ? await q.first<{ n: number }>(`SELECT COUNT(*) AS n FROM outbox WHERE entry_id = ? AND status = ?`, [entryId, status])
      : await q.first<{ n: number }>(`SELECT COUNT(*) AS n FROM outbox WHERE entry_id = ?`, [entryId]);
    return row?.n ?? 0;
  },
  async markRejected(q: Queryable, seq: number, error: OutboxError | undefined, attempts: number): Promise<void> {
    await q.run(`UPDATE outbox SET status = 'rejected', error = ?, attempts = ? WHERE seq = ?`, [error ? JSON.stringify(error) : null, attempts, seq]);
  },
  /** Called ONLY after the server has answered for this item. */
  async acknowledge(q: Queryable, seq: number): Promise<void> {
    await q.run(`DELETE FROM outbox WHERE seq = ?`, [seq]);
  },
  /** The refused versions of an entry, once the person has changed it again (the corrected version replaces them). */
  async dropRejected(q: Queryable, entryId: string): Promise<void> {
    await q.run(`DELETE FROM outbox WHERE entry_id = ? AND status = 'rejected'`, [entryId]);
  },
};

export const debtOutbox = {
  async add(q: Queryable, item: DebtOutboxItem): Promise<number> {
    const r = await q.run(`INSERT INTO debt_outbox (item_id, payload, created_at, status, attempts, error) VALUES (?, ?, ?, ?, ?, ?)`, [
      item.itemId,
      JSON.stringify(item.payload),
      item.createdAt,
      item.status,
      item.attempts,
      item.error ? JSON.stringify(item.error) : null,
    ]);
    return r.lastInsertRowId;
  },
  async all(q: Queryable, status?: DebtOutboxItem["status"]): Promise<DebtOutboxItem[]> {
    const rows = status ? await q.all<Row>(`SELECT * FROM debt_outbox WHERE status = ? ORDER BY seq`, [status]) : await q.all<Row>(`SELECT * FROM debt_outbox ORDER BY seq`);
    return rows.map(debtOutboxFromRow);
  },
  async count(q: Queryable, status?: DebtOutboxItem["status"]): Promise<number> {
    const row = status ? await q.first<{ n: number }>(`SELECT COUNT(*) AS n FROM debt_outbox WHERE status = ?`, [status]) : await q.first<{ n: number }>(`SELECT COUNT(*) AS n FROM debt_outbox`);
    return row?.n ?? 0;
  },
  async countFor(q: Queryable, itemId: string, status?: DebtOutboxItem["status"]): Promise<number> {
    const row = status
      ? await q.first<{ n: number }>(`SELECT COUNT(*) AS n FROM debt_outbox WHERE item_id = ? AND status = ?`, [itemId, status])
      : await q.first<{ n: number }>(`SELECT COUNT(*) AS n FROM debt_outbox WHERE item_id = ?`, [itemId]);
    return row?.n ?? 0;
  },
  async waitingIds(q: Queryable): Promise<Set<string>> {
    return new Set((await q.all<{ item_id: string }>(`SELECT DISTINCT item_id FROM debt_outbox`)).map((r) => r.item_id));
  },
  async markRejected(q: Queryable, seq: number, error: OutboxError | undefined, attempts: number): Promise<void> {
    await q.run(`UPDATE debt_outbox SET status = 'rejected', error = ?, attempts = ? WHERE seq = ?`, [error ? JSON.stringify(error) : null, attempts, seq]);
  },
  async acknowledge(q: Queryable, seq: number): Promise<void> {
    await q.run(`DELETE FROM debt_outbox WHERE seq = ?`, [seq]);
  },
  async dropRejected(q: Queryable, itemId: string): Promise<void> {
    await q.run(`DELETE FROM debt_outbox WHERE item_id = ? AND status = 'rejected'`, [itemId]);
  },
};

const DEBT_COLUMNS = "id, direction, person_name, initial_kobo, due_on, note, forgiven_at, celebrated_at, client_updated_at, deleted, synced";
const debtParams = (d: LocalDebt): SqlValue[] => [d.id, d.direction, d.personName, d.initialKobo, d.dueOn, d.note, d.forgivenAt, d.celebratedAt, d.clientUpdatedAt, d.deleted ? 1 : 0, d.synced ? 1 : 0];

export const debts = {
  async get(q: Queryable, id: string): Promise<LocalDebt | undefined> {
    const row = await q.first<Row>(`SELECT * FROM debts WHERE id = ?`, [id]);
    return row ? debtFromRow(row) : undefined;
  },
  async put(q: Queryable, d: LocalDebt): Promise<void> {
    await q.run(`INSERT OR REPLACE INTO debts (${DEBT_COLUMNS}) VALUES (${placeholdersFor(DEBT_COLUMNS)})`, debtParams(d));
  },
  async add(q: Queryable, d: LocalDebt): Promise<void> {
    await q.run(`INSERT INTO debts (${DEBT_COLUMNS}) VALUES (${placeholdersFor(DEBT_COLUMNS)})`, debtParams(d));
  },
  async where(q: Queryable, clause: string, params: SqlValue[] = []): Promise<LocalDebt[]> {
    return (await q.all<Row>(`SELECT * FROM debts ${clause}`, params)).map(debtFromRow);
  },
  async setSynced(q: Queryable, id: string): Promise<void> {
    await q.run(`UPDATE debts SET synced = 1 WHERE id = ?`, [id]);
  },
};

const INCREASE_COLUMNS = "id, debt_id, amount_kobo, added_on, note, client_updated_at, deleted, synced";
const increaseParams = (i: LocalIncrease): SqlValue[] => [i.id, i.debtId, i.amountKobo, i.addedOn, i.note, i.clientUpdatedAt, i.deleted ? 1 : 0, i.synced ? 1 : 0];

export const increases = {
  async get(q: Queryable, id: string): Promise<LocalIncrease | undefined> {
    const row = await q.first<Row>(`SELECT * FROM debt_increases WHERE id = ?`, [id]);
    return row ? increaseFromRow(row) : undefined;
  },
  async put(q: Queryable, i: LocalIncrease): Promise<void> {
    await q.run(`INSERT OR REPLACE INTO debt_increases (${INCREASE_COLUMNS}) VALUES (${placeholdersFor(INCREASE_COLUMNS)})`, increaseParams(i));
  },
  async add(q: Queryable, i: LocalIncrease): Promise<void> {
    await q.run(`INSERT INTO debt_increases (${INCREASE_COLUMNS}) VALUES (${placeholdersFor(INCREASE_COLUMNS)})`, increaseParams(i));
  },
  async where(q: Queryable, clause: string, params: SqlValue[] = []): Promise<LocalIncrease[]> {
    return (await q.all<Row>(`SELECT * FROM debt_increases ${clause}`, params)).map(increaseFromRow);
  },
  async setSynced(q: Queryable, id: string): Promise<void> {
    await q.run(`UPDATE debt_increases SET synced = 1 WHERE id = ?`, [id]);
  },
};

export const meta = {
  async get(q: Queryable, key: string): Promise<string | undefined> {
    return (await q.first<{ value: string }>(`SELECT value FROM meta WHERE key = ?`, [key]))?.value;
  },
  async put(q: Queryable, key: string, value: string): Promise<void> {
    await q.run(`INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`, [key, value]);
  },
};

function placeholdersFor(columns: string) {
  return columns
    .split(",")
    .map(() => "?")
    .join(", ");
}

/** Every table that holds the diary, in the order a copy must fill them. */
export const DIARY_TABLES = ["entries", "outbox", "debts", "debt_increases", "debt_outbox", "meta"] as const;
