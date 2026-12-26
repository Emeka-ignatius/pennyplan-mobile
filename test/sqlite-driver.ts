import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { RunResult, SqlConnection, SqlDriver, SqlValue } from "@/lib/offline-sync/sql";

/**
 * The tests' stand-in for `expo-sqlite`: the real SQLite engine (better-sqlite3 bundles it), on real files in a temporary folder.
 * So "restart the app" is closing the file and opening it again, transactions really roll back, and the very same SQL runs as on
 * the phone. Only the transport differs: better-sqlite3 answers at once, so every call here waits one turn of the event loop, the
 * way the phone's native calls do, which lets the tests catch work that interleaves badly.
 */
export interface TestDriver extends SqlDriver {
  dir: string;
  /** Makes the next statement that matches throw, as a full disk or a killed app would. Cleared once it fires. */
  failNext(match: RegExp): void;
  /** Every statement run, for tests that check what was written. */
  statements: string[];
  /** The app dies: every open file is dropped on the spot, with no COMMIT. SQLite throws away whatever was not committed. */
  crash(): void;
}

let counter = 0;

export function createTestDriver(): TestDriver {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `pennyplan-sqlite-${process.pid}-${++counter}-`));
  const file = (name: string) => path.join(dir, `${name}.db`);
  const open = new Set<Database.Database>();
  let fault: RegExp | null = null;
  const statements: string[] = [];

  const check = (sql: string) => {
    statements.push(sql);
    if (fault && fault.test(sql)) {
      fault = null;
      throw new Error(`injected failure on: ${sql}`);
    }
  };
  const turn = () => new Promise<void>((resolve) => setImmediate(resolve));

  const driver: TestDriver = {
    dir,
    statements,
    failNext(match) {
      fault = match;
    },
    crash() {
      for (const db of open) {
        try {
          db.close(); // an open transaction is rolled back by SQLite, exactly as when the process dies
        } catch {
          // already gone
        }
      }
      open.clear();
    },
    async open(name) {
      await turn();
      const db = new Database(file(name));
      open.add(db);
      const conn: SqlConnection = {
        async exec(sql) {
          await turn();
          check(sql);
          db.exec(sql);
        },
        async run(sql, params: SqlValue[]): Promise<RunResult> {
          await turn();
          check(sql);
          const r = db.prepare(sql).run(...params);
          return { changes: r.changes, lastInsertRowId: Number(r.lastInsertRowid) };
        },
        async all<T>(sql: string, params: SqlValue[]): Promise<T[]> {
          await turn();
          check(sql);
          const stmt = db.prepare(sql);
          return (stmt.reader ? stmt.all(...params) : (stmt.run(...params), [])) as T[];
        },
        async close() {
          if (open.has(db)) {
            open.delete(db);
            db.close();
          }
        },
      };
      return conn;
    },
    async exists(name) {
      return fs.existsSync(file(name));
    },
    async remove(name) {
      for (const suffix of ["", "-wal", "-shm", "-journal"]) fs.rmSync(file(name) + suffix, { force: true });
    },
  };
  return driver;
}
