import { onlineManager } from "@tanstack/react-query";
import { File } from "expo-file-system";
import * as Network from "expo-network";
import * as SQLite from "expo-sqlite";
import { AppState } from "react-native";

import { fetchDebts, fetchEntryChanges, sendDebts, sendEntries } from "./api";
import { runSyncCycle } from "./cycle";
import { MAIN_DB, PennyPlanDb } from "./db";
import { outboxCounts } from "./outbox";
import type { SqlConnection, SqlDriver, SqlValue } from "./sql";
import type { SyncOutcome } from "./sync";
import { startSyncTriggers, type SyncTriggers } from "./triggers";

/**
 * The phone's side of the diary: `expo-sqlite` files in the app's private storage, `expo-network` for the connection hint, and
 * React Native's AppState for "back to the front". Everything else is plain code, tested with the real SQLite engine in Jest.
 */

const fileName = (name: string) => `${name}.db`;

/** The `expo-sqlite` driver. Each call is one native statement; the queue and transactions are in `sql.ts`. */
export const expoDriver: SqlDriver = {
  async open(name) {
    const db = await SQLite.openDatabaseAsync(fileName(name));
    const conn: SqlConnection = {
      exec: (sql) => db.execAsync(sql),
      run: async (sql, params) => {
        const r = await db.runAsync(sql, params);
        return { changes: r.changes, lastInsertRowId: r.lastInsertRowId };
      },
      all: <T,>(sql: string, params: SqlValue[]) => db.getAllAsync<T>(sql, params),
      close: () => db.closeAsync(),
    };
    return conn;
  },
  async exists(name) {
    const dir = String(SQLite.defaultDatabaseDirectory);
    return new File(dir.startsWith("file:") ? dir : `file://${dir}`, fileName(name)).exists;
  },
  async remove(name) {
    await SQLite.deleteDatabaseAsync(fileName(name));
  },
};

let shared: Promise<PennyPlanDb> | null = null;

/** The one diary the app uses, opened (and upgraded) once. Screens pass it to the reading functions; they never write SQL. */
export function getDb(): Promise<PennyPlanDb> {
  if (!shared) {
    shared = PennyPlanDb.open(expoDriver, MAIN_DB);
    shared.catch(() => {
      shared = null; // let the next call try again rather than keep a failure forever
    });
  }
  return shared;
}

/** The phone's network, as a hint: connected AND not known to be without internet. */
export function subscribeNetwork(onChange: (online: boolean) => void): () => void {
  const read = (s: { isConnected?: boolean | null; isInternetReachable?: boolean | null }) => s.isConnected !== false && s.isInternetReachable !== false;
  void Network.getNetworkStateAsync()
    .then((s) => onChange(read(s)))
    .catch(() => undefined);
  const subscription = Network.addNetworkStateListener((s) => onChange(read(s)));
  return () => subscription.remove();
}

/** TanStack Query's idea of "online" follows the phone's network (the web gets this from the browser). Returns the function that stops it. */
export function watchNetwork(): () => void {
  onlineManager.setEventListener((setOnline) => subscribeNetwork(setOnline));
  return () => onlineManager.setEventListener(() => undefined);
}

export function subscribeForeground(onForeground: () => void): () => void {
  let last = AppState.currentState;
  const subscription = AppState.addEventListener("change", (next) => {
    if (next === "active" && last !== "active") onForeground();
    last = next;
  });
  return () => subscription.remove();
}

/**
 * Starts syncing for the person signed in: once now, on reconnect, on foreground, and with growing pauses while something waits.
 * Call it only AFTER `claimPhone(db, userId)` returned "ok". `getUserId` must read the session as it is NOW (null once signed out),
 * so a change of session stops sending between batches. Returns the function that stops it (call it first when signing out), with
 * `request()` attached: a sync asked for after a change was saved (screens reach it through `requestSync()` in lib/auth/phone.ts).
 */
export function startOfflineSync(db: PennyPlanDb, getUserId: () => string | null, onOutcome?: (outcome: SyncOutcome) => void): SyncTriggers {
  return startSyncTriggers({
    runCycle: async () => (getUserId() ? runSyncCycle(db, getUserId, { sendEntries, sendDebts, fetchChanges: fetchEntryChanges, fetchDebts }) : undefined),
    pendingCount: async () => (await outboxCounts(db)).pending,
    subscribeNetwork,
    subscribeForeground,
    onOutcome,
  });
}

/**
 * One sync, at once, sharing a running one. It does NOT update the phone's sync mark or end an expired session: screens call
 * `requestSync()` from lib/auth/phone.ts instead (it goes through the triggers, the backoff and the sign-in handling).
 */
export function sendNow(db: PennyPlanDb, getUserId: () => string | null): Promise<SyncOutcome> {
  return runSyncCycle(db, getUserId, { sendEntries, sendDebts, fetchChanges: fetchEntryChanges, fetchDebts });
}
