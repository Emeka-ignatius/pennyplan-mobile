import { isLanguageCode, type LanguageCode } from "@/lib/i18n/languages";

import { DIARY_TABLES, meta, PennyPlanDb } from "./db";
import { exclusive } from "./lock";
import type { Queryable, SqlValue } from "./sql";

const OWNER_KEY = "ownerId";

/**
 * Entries on this phone belong to whoever created them. If a DIFFERENT person signs in on the same phone, their account must never
 * receive the first person's entries, and they must never see them.
 *
 *  - "ok":       first sign-in here, or the same person: sync as normal.
 *  - "mismatch": a different account. Do NOT sync. Call `switchOwner` (or `claimPhone`, which does both).
 */
export async function bindOwner(db: PennyPlanDb, userId: string): Promise<"ok" | "mismatch"> {
  return db.transaction((tx) => bindIn(tx, userId));
}

async function bindIn(tx: Queryable, userId: string): Promise<"ok" | "mismatch"> {
  const current = await meta.get(tx, OWNER_KEY);
  if (current === undefined) {
    await meta.put(tx, OWNER_KEY, userId);
    return "ok";
  }
  return current === userId ? "ok" : "mismatch";
}

/** Who the diary on this phone belongs to, or null before the first sign-in. */
export const ownerOf = async (db: PennyPlanDb): Promise<string | null> => (await meta.get(db.sql, OWNER_KEY)) ?? null;

/** Clearing was refused because something has not reached the server. Nothing was touched. */
export class UnsentWorkError extends Error {
  constructor(readonly count: number) {
    super(`${count} change(s) have not reached the server yet, so nothing was cleared.`);
  }
}

const unsentIn = async (q: Queryable) => (await q.first<{ n: number }>(`SELECT (SELECT COUNT(*) FROM outbox) + (SELECT COUNT(*) FROM debt_outbox) AS n`))?.n ?? 0;

async function clearIn(tx: Queryable): Promise<void> {
  for (const table of DIARY_TABLES) await tx.run(`DELETE FROM ${table}`);
}

/**
 * Wipes everything stored on this phone. It REFUSES (with `UnsentWorkError`, touching nothing) while anything in either outbox has
 * not been acknowledged by the server. The only way past that is the explicit fallback the web also keeps, `discardUnsent: true`,
 * for after the person has been told the number and chose to lose it, or after their account was deleted. Waits for a running sync.
 */
export async function clearLocalData(db: PennyPlanDb, options: { discardUnsent?: boolean } = {}): Promise<void> {
  await exclusive(db, () =>
    db.transaction(async (tx) => {
      const unsent = await unsentIn(tx);
      if (unsent > 0 && options.discardUnsent !== true) throw new UnsentWorkError(unsent);
      await clearIn(tx);
    }),
  );
}

// ------------------------------------------------------------------------------------------------ switching person, without losing anything

/** The parked diary's file name. Characters a file name cannot safely hold are spelled out, so two ids never share a file. */
export const parkedName = (ownerId: string): string => `pennyplan-parked-${ownerId.replace(/[^A-Za-z0-9_-]/g, (c) => `.${c.charCodeAt(0).toString(16)}.`)}`;

type Snapshot = Record<(typeof DIARY_TABLES)[number], Record<string, SqlValue>[]>;

async function readAll(q: Queryable): Promise<Snapshot> {
  const out = {} as Snapshot;
  for (const table of DIARY_TABLES) out[table] = await q.all<Record<string, SqlValue>>(`SELECT * FROM ${table}`);
  return out;
}

/** What is queued, exactly: if this changes between parking and clearing, something new arrived and must be parked too. */
async function fingerprint(q: Queryable): Promise<string> {
  const a = await q.all<{ seq: number; status: string }>(`SELECT seq, status FROM outbox ORDER BY seq`);
  const b = await q.all<{ seq: number; status: string }>(`SELECT seq, status FROM debt_outbox ORDER BY seq`);
  return JSON.stringify([a, b]);
}

/** Puts every row of `rows` into the (already emptied) tables. Outbox rows keep their `seq`, so their order is kept. */
async function writeAll(tx: Queryable, rows: Snapshot): Promise<void> {
  for (const table of DIARY_TABLES) {
    for (const row of rows[table]) {
      const columns = Object.keys(row);
      await tx.run(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`, columns.map((c) => row[c]));
    }
  }
}

const queuedKeys = (rows: Snapshot) =>
  new Set([...rows.outbox.map((r) => `e|${String(r.entry_id)}|${String(r.payload)}`), ...rows.debt_outbox.map((r) => `d|${String(r.item_id)}|${String(r.payload)}`)]);

/**
 * Sets the leaving person's diary aside in its own file and checks the copy before trusting it. An older parked copy is replaced ONLY
 * when every unsent change in it is also in the diary being parked now (it was handed back earlier and its file was not deleted yet).
 * Otherwise (it could not be read when they signed in) this stops, and nothing is cleared, rather than overwrite unsent work.
 */
async function park(db: PennyPlanDb, ownerId: string, rows: Snapshot): Promise<void> {
  const parked = await PennyPlanDb.open(db.driver, parkedName(ownerId));
  try {
    await parked.transaction(async (tx) => {
      const older = await readAll(tx);
      const now = queuedKeys(rows);
      for (const key of queuedKeys(older)) if (!now.has(key)) throw new Error("An older parked copy holds unsent work that is not in this diary; nothing was cleared.");
      await clearIn(tx);
      await writeAll(tx, rows);
    });
    const check = await parked.sql.first<{ a: number; b: number }>(`SELECT (SELECT COUNT(*) FROM outbox) AS a, (SELECT COUNT(*) FROM debt_outbox) AS b`);
    if (check?.a !== rows.outbox.length || check?.b !== rows.debt_outbox.length) throw new Error("The parked copy does not match the diary; nothing was cleared.");
  } finally {
    await parked.close();
  }
}

/** The signing-in person's parked diary, or null when there is none (or it cannot be read: they then start fresh and refill from the server). */
async function readParked(db: PennyPlanDb, userId: string): Promise<Snapshot | null> {
  const name = parkedName(userId);
  if (!(await db.driver.exists(name))) return null;
  try {
    const back = await PennyPlanDb.open(db.driver, name);
    try {
      return await back.transaction(readAll);
    } finally {
      await back.close();
    }
  } catch {
    return null; // the parked file is kept; nothing is deleted
  }
}

const MAX_TRIES = 3;

/**
 * A different account has signed in on a phone that holds someone else's diary. Nothing is asked and nothing is lost:
 *  - what the other person already sent is on the server (their diary refills on their next sign-in), so it is dropped here;
 *  - what they have NOT sent (waiting or refused, in either outbox) is first copied to a database file of its own,
 *    `pennyplan-parked-<their id>`, which only their sign-in ever opens again. It never mixes with this person's diary and is never
 *    sent from this account;
 *  - if THIS person set work aside earlier, it is handed back.
 *
 * Every step is safe to stop halfway: (1) copy out to the parked file and check it; (2) in ONE transaction on the diary: confirm
 * nothing new was queued since the copy, clear, put back this person's parked work, and bind the phone to them; (3) only then delete
 * their parked file. A crash before (2) leaves the diary as it was; (2) is all or nothing; a crash before (3) leaves a spare copy.
 * Waits for a running sync, and no sync can start until it is done.
 */
export async function switchOwner(db: PennyPlanDb, userId: string): Promise<"ok" | "mismatch"> {
  return exclusive(db, async () => {
    const current = await meta.get(db.sql, OWNER_KEY);
    if (current === undefined || current === userId) return bindOwner(db, userId);

    for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
      const leaving = await db.transaction(async (tx) => ({ rows: await readAll(tx), print: await fingerprint(tx) }));
      const unsent = leaving.rows.outbox.length + leaving.rows.debt_outbox.length;
      if (unsent > 0) await park(db, current, leaving.rows);

      const incoming = await readParked(db, userId);
      const done = await db.transaction(async (tx) => {
        if ((await fingerprint(tx)) !== leaving.print) return false; // something was queued meanwhile: park again, with it
        await clearIn(tx);
        if (incoming) await writeAll(tx, incoming);
        await meta.put(tx, OWNER_KEY, userId);
        return true;
      });
      if (!done) continue;
      if (incoming) await db.driver.remove(parkedName(userId)).catch(() => undefined); // a spare copy left behind is harmless
      return "ok";
    }
    throw new Error("The diary kept changing while the phone was being handed over.");
  });
}

/** Whether a parked diary is waiting on this phone for that person (for a calm "your unsent entries are safe" line). */
export const hasParked = (db: PennyPlanDb, userId: string) => db.driver.exists(parkedName(userId));

// ------------------------------------------------------------------------------------------------ the profile the phone remembers

export interface SavedProfile {
  ownerId: string | null;
  name: string | null;
  lang: LanguageCode;
}

/** Remembered so the diary can open with no signal, in the right language, for the right person. */
export async function saveProfile(db: PennyPlanDb, profile: { id: string; name: string | null; lang: LanguageCode }): Promise<void> {
  await db.transaction(async (tx) => {
    if ((await bindIn(tx, profile.id)) !== "ok") return; // never overwrite another person's details
    await meta.put(tx, "profileName", profile.name ?? "");
    await meta.put(tx, "profileLang", profile.lang);
  });
}

export async function savedProfile(db: PennyPlanDb): Promise<SavedProfile> {
  const [owner, name, lang] = await Promise.all([meta.get(db.sql, OWNER_KEY), meta.get(db.sql, "profileName"), meta.get(db.sql, "profileLang")]);
  return { ownerId: owner ?? null, name: name || null, lang: isLanguageCode(lang) ? lang : "EN" };
}
