// Native only: the one-queue database every function relies on.
import { createTestDriver } from "@/test/diary";

import { SqlDb } from "./sql";

async function fresh() {
  const driver = createTestDriver();
  const db = new SqlDb(await driver.open("t"));
  await db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)");
  return { driver, db };
}

describe("the diary database", () => {
  it("rolls a transaction back completely when it throws", async () => {
    const { db } = await fresh();
    await expect(
      db.transaction(async (tx) => {
        await tx.run("INSERT INTO t (v) VALUES ('a')");
        throw new Error("stop");
      }),
    ).rejects.toThrow("stop");
    expect(await db.all("SELECT * FROM t")).toEqual([]);
    await db.close();
  });

  it("lets nothing read or write between a transaction's statements", async () => {
    const { db } = await fresh();
    const seen: number[] = [];
    const tx = db.transaction(async (q) => {
      await q.run("INSERT INTO t (v) VALUES ('a')");
      await new Promise((r) => setTimeout(r, 20));
      await q.run("INSERT INTO t (v) VALUES ('b')");
    });
    const read = db.all<{ n: number }>("SELECT COUNT(*) AS n FROM t").then((r) => seen.push(r[0].n));
    await Promise.all([tx, read]);
    expect(seen).toEqual([2]); // the read waited for the whole transaction
    await db.close();
  });

  it("refuses a transaction's handle once it has finished, and a closed database", async () => {
    const { db } = await fresh();
    let kept: { run: (sql: string) => Promise<unknown> } | null = null;
    await db.transaction(async (q) => {
      kept = q;
    });
    expect(() => kept!.run("INSERT INTO t (v) VALUES ('late')")).toThrow();
    await db.close();
    expect(() => db.all("SELECT 1")).toThrow();
  });

  it("a crash before COMMIT keeps nothing of the transaction", async () => {
    const { driver, db } = await fresh();
    let inside!: () => void;
    const reached = new Promise<void>((r) => (inside = r));
    void db
      .transaction(async (q) => {
        await q.run("INSERT INTO t (v) VALUES ('half')");
        inside();
        await new Promise((r) => setTimeout(r, 50));
      })
      .catch(() => undefined);
    await reached;
    driver.crash();
    const again = new SqlDb(await driver.open("t"));
    expect(await again.all("SELECT * FROM t")).toEqual([]);
    await again.close();
  });
});
