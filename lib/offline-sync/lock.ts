import type { PennyPlanDb } from "./db";

/**
 * One thing at a time touches the queue as a whole. The web uses the browser's lock (one tab at a time); a phone has one JavaScript
 * runtime, so a lock per open database is enough:
 *  - a sync that starts while one is running SHARES the running one (open, reconnect, foreground and "Send now" can all fire at once,
 *    and only one request goes out);
 *  - switching person or clearing the phone waits for a running sync to finish, and while it runs, a sync that is asked for answers
 *    "busy" instead of sending (so nothing of one person is ever sent while the phone is being handed to another).
 */
type Held = { kind: "sync" | "exclusive"; done: Promise<unknown> };
const held = new WeakMap<PennyPlanDb, Held>();

export type Busy = { state: "busy" };

export function shareSync<T>(db: PennyPlanDb, start: () => Promise<T>): Promise<T | Busy> {
  const current = held.get(db);
  if (current?.kind === "sync") return current.done as Promise<T>;
  if (current?.kind === "exclusive") return Promise.resolve({ state: "busy" });
  const done: Promise<T> = Promise.resolve()
    .then(start)
    .finally(() => {
      if (held.get(db)?.done === done) held.delete(db);
    });
  held.set(db, { kind: "sync", done });
  return done;
}

export async function exclusive<T>(db: PennyPlanDb, work: () => Promise<T>): Promise<T> {
  for (let current = held.get(db); current; current = held.get(db)) await current.done.catch(() => undefined);
  const done: Promise<T> = Promise.resolve()
    .then(work)
    .finally(() => {
      if (held.get(db)?.done === done) held.delete(db);
    });
  held.set(db, { kind: "exclusive", done });
  return done;
}

/** True while a sync or a switch is running (for a "Sending…" state). */
export const isBusy = (db: PennyPlanDb) => held.has(db);
