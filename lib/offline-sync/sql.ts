/**
 * The small SQL surface the diary uses, so the same code (and the same SQL) runs on the phone (`expo-sqlite`) and in the tests
 * (`better-sqlite3`, which is the real SQLite engine too). A driver only knows how to run one statement; everything that keeps
 * data safe (transactions, one writer at a time, the order of work) lives here, so the tests exercise exactly what the phone runs.
 */

export type SqlValue = string | number | null;

export interface RunResult {
  changes: number;
  lastInsertRowId: number;
}

/** One open database file, as a driver gives it. Calls are never made at the same time (the `SqlDb` queue sees to that). */
export interface SqlConnection {
  exec(sql: string): Promise<void>;
  run(sql: string, params: SqlValue[]): Promise<RunResult>;
  all<T>(sql: string, params: SqlValue[]): Promise<T[]>;
  close(): Promise<void>;
}

/** Opens, finds and deletes database files by name. The phone's files live in the app's private storage. */
export interface SqlDriver {
  open(name: string): Promise<SqlConnection>;
  exists(name: string): Promise<boolean>;
  remove(name: string): Promise<void>;
}

/** What code inside or outside a transaction may call. */
export interface Queryable {
  run(sql: string, params?: SqlValue[]): Promise<RunResult>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
}

/**
 * A database with ONE queue: every statement and every transaction waits its turn. Why: `expo-sqlite` shares one connection, and
 * its own `withTransactionAsync` lets an unrelated query slip in between a transaction's statements. Here a transaction holds the
 * queue from BEGIN to COMMIT, so nothing else can read half of it or write into it, the same promise IndexedDB gives the web.
 *
 * Inside `transaction(fn)`, use ONLY the handle `fn` receives: a call on the outer database from inside would wait for the
 * transaction that is waiting for it (a deadlock). Every function in this module takes a `Queryable` for that reason.
 */
export class SqlDb implements Queryable {
  private tail: Promise<unknown> = Promise.resolve();
  private closed = false;

  constructor(private readonly conn: SqlConnection) {}

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.tail.then(work, work);
    this.tail = next.catch(() => undefined);
    return next;
  }

  private guard() {
    if (this.closed) throw new Error("The diary database is closed.");
  }

  run(sql: string, params: SqlValue[] = []): Promise<RunResult> {
    this.guard();
    return this.enqueue(() => this.conn.run(sql, params));
  }

  all<T>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    this.guard();
    return this.enqueue(() => this.conn.all<T>(sql, params));
  }

  async first<T>(sql: string, params: SqlValue[] = []): Promise<T | null> {
    return (await this.all<T>(sql, params))[0] ?? null;
  }

  exec(sql: string): Promise<void> {
    this.guard();
    return this.enqueue(() => this.conn.exec(sql));
  }

  /**
   * All or nothing: if `fn` throws, or the app dies before COMMIT, SQLite rolls everything back. `BEGIN IMMEDIATE` takes the
   * write lock at once, so a second connection (another process) can never interleave.
   */
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
    this.guard();
    return this.enqueue(async () => {
      const conn = this.conn;
      let open = true;
      const tx: Queryable = {
        run: (sql, params = []) => {
          if (!open) throw new Error("This transaction has already finished.");
          return conn.run(sql, params);
        },
        all: <R>(sql: string, params: SqlValue[] = []) => {
          if (!open) throw new Error("This transaction has already finished.");
          return conn.all<R>(sql, params);
        },
        first: async <R>(sql: string, params: SqlValue[] = []) => {
          if (!open) throw new Error("This transaction has already finished.");
          return (await conn.all<R>(sql, params))[0] ?? null;
        },
      };
      await conn.exec("BEGIN IMMEDIATE");
      try {
        const result = await fn(tx);
        await conn.exec("COMMIT");
        return result;
      } catch (error) {
        try {
          await conn.exec("ROLLBACK");
        } catch {
          // SQLite already rolled back (for example after a full disk); the original error is the one that matters
        }
        throw error;
      } finally {
        open = false;
      }
    });
  }

  /** Waits for every queued call, then closes the file. */
  async close(): Promise<void> {
    if (this.closed) return;
    await this.enqueue(async () => undefined);
    this.closed = true;
    await this.conn.close();
  }

  get isClosed() {
    return this.closed;
  }
}

/** `?, ?, ?` for an `IN (...)` list. */
export const placeholders = (n: number) => Array.from({ length: n }, () => "?").join(", ");
