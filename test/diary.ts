import { PennyPlanDb } from "@/lib/offline-sync/db";

import { createTestDriver, type TestDriver } from "./sqlite-driver";

/** A fresh diary on its own temporary SQLite file. `reopen()` is an app restart: close the file and open it again. */
export async function openTestDiary(driver: TestDriver = createTestDriver(), name?: string) {
  const db = await PennyPlanDb.open(driver, name);
  return db;
}

export async function restart(db: PennyPlanDb): Promise<PennyPlanDb> {
  await db.close();
  return PennyPlanDb.open(db.driver, db.name);
}

export { createTestDriver };
