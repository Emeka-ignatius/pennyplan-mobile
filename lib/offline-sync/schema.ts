import type { SqlDb } from "./sql";

/**
 * The stored format of the diary, versioned with SQLite's `user_version`. A phone only ever moves forward through these steps, each
 * in ONE transaction with its version number, so a step that is interrupted leaves the phone exactly on the version before it.
 *
 * Rules (STRICT, see CLAUDE.md here):
 *  - Never edit a step that has shipped. Add a new one. `schema.test.ts` pins version 1's text, so an edit in place fails the tests.
 *  - A step carries every row forward. Never DROP a table that holds entries, debts or outbox items without first copying every row
 *    into its replacement in the same step (the test of a rebuilding step in `schema.test.ts` shows how).
 *  - An outbox payload is stored as the JSON that was queued and sent exactly as written: a step never rewrites a payload.
 */
export interface Migration {
  version: number;
  sql: string;
}

const V1 = `
CREATE TABLE entries (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL,
  amount_kobo INTEGER NOT NULL,
  category_id TEXT,
  account_id TEXT,
  occurred_at TEXT NOT NULL,
  note TEXT,
  counterparty TEXT,
  source TEXT NOT NULL,
  confidence REAL,
  debt_id TEXT,
  business_kind TEXT,
  business_category TEXT,
  client_updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  synced INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX entries_occurred_at ON entries (occurred_at);
CREATE INDEX entries_debt_id ON entries (debt_id);
CREATE INDEX entries_business_kind ON entries (business_kind);

CREATE TABLE outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'rejected')),
  attempts INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  format INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX outbox_entry_id ON outbox (entry_id);
CREATE INDEX outbox_status ON outbox (status, seq);

CREATE TABLE debts (
  id TEXT PRIMARY KEY NOT NULL,
  direction TEXT NOT NULL,
  person_name TEXT NOT NULL,
  initial_kobo INTEGER NOT NULL,
  due_on TEXT,
  note TEXT,
  forgiven_at TEXT,
  celebrated_at TEXT,
  client_updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE debt_increases (
  id TEXT PRIMARY KEY NOT NULL,
  debt_id TEXT NOT NULL,
  amount_kobo INTEGER NOT NULL,
  added_on TEXT NOT NULL,
  note TEXT,
  client_updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  synced INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX debt_increases_debt_id ON debt_increases (debt_id);

CREATE TABLE debt_outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'rejected')),
  attempts INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  format INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX debt_outbox_item_id ON debt_outbox (item_id);
CREATE INDEX debt_outbox_status ON debt_outbox (status, seq);

CREATE TABLE meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;

/** Every step, oldest first. The last one is the version this app writes. */
export const MIGRATIONS: readonly Migration[] = [{ version: 1, sql: V1 }];

export const CURRENT_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

/** The phone holds a diary written by a NEWER app (an update was rolled back). It is left untouched rather than guessed at. */
export class DiaryTooNewError extends Error {
  constructor(readonly found: number, readonly known: number) {
    super(`The diary on this phone is version ${found}; this app knows up to version ${known}.`);
  }
}

/** Splits a step into statements (none of ours has a ";" inside a string). */
const statements = (sql: string) =>
  sql
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

export async function schemaVersion(db: SqlDb): Promise<number> {
  return (await db.first<{ user_version: number }>("PRAGMA user_version"))?.user_version ?? 0;
}

/**
 * Brings the database up to the newest version, one step at a time. Each step and its new version number commit together, so an
 * interrupted upgrade simply runs again next time. Returns the version it ended on.
 */
export async function migrate(db: SqlDb, steps: readonly Migration[] = MIGRATIONS): Promise<number> {
  const known = steps[steps.length - 1].version;
  let version = await schemaVersion(db);
  if (version > known) throw new DiaryTooNewError(version, known);
  for (const step of steps) {
    if (step.version <= version) continue;
    await db.transaction(async (tx) => {
      for (const statement of statements(step.sql)) await tx.run(statement);
      // (user_version is part of the database header, so it commits or rolls back with the step)
      await tx.run(`PRAGMA user_version = ${Number(step.version)}`);
    });
    version = step.version;
  }
  return version;
}
