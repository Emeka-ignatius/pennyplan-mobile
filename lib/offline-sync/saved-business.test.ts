// Native twin of the web's lib/offline-sync/saved-business.test.ts: the same cases, on the real SQLite engine.
import { openTestDiary, peek } from "@/test/diary";

import type { PennyPlanDb } from "./db";
import { bindOwner, clearLocalData, switchOwner } from "./owner";
import { saveBusiness, savedBusiness } from "./saved-business";

let db: PennyPlanDb;
beforeEach(async () => {
  db = await openTestDiary();
});
afterEach(async () => {
  await db.close().catch(() => undefined);
});

const ikes = { name: "Ike's Kitchen", startedOn: "2026-09-01", openingCashKobo: 5_000_000, paused: false, sells: "FOOD" as const };

describe("the business the phone remembers", () => {
  it("knows nothing until it is told, then remembers a business, or that there is none", async () => {
    expect(await savedBusiness(db)).toBeNull();
    await saveBusiness(db, "ada", ikes);
    expect(await savedBusiness(db)).toEqual({ business: ikes });
    await saveBusiness(db, "ada", null);
    expect(await savedBusiness(db)).toEqual({ business: null });
  });

  it("keeps a turned-off business as turned off", async () => {
    await saveBusiness(db, "ada", { ...ikes, paused: true, openingCashKobo: null });
    expect(await savedBusiness(db)).toEqual({ business: { ...ikes, paused: true, openingCashKobo: null } });
  });

  it("never writes another person's business onto this phone", async () => {
    await bindOwner(db, "ada");
    await saveBusiness(db, "tunde", ikes);
    expect(await savedBusiness(db)).toBeNull();
  });

  it("goes when the phone is cleared, and when a different person takes the phone over", async () => {
    await saveBusiness(db, "ada", ikes);
    await clearLocalData(db);
    expect(await savedBusiness(db)).toBeNull();

    await saveBusiness(db, "ada", ikes);
    expect(await switchOwner(db, "tunde")).toBe("ok");
    expect(await savedBusiness(db)).toBeNull(); // Tunde never sees Ada's business, even with no signal
  });

  it("remembers what the business sells, and reads a row saved before it was asked (or an unknown value) as not said", async () => {
    await saveBusiness(db, "ada", { ...ikes, sells: "PHONES_GADGETS" });
    expect((await savedBusiness(db))?.business?.sells).toBe("PHONES_GADGETS");
    await peek.putMeta(db, "business", JSON.stringify({ business: { name: "Old", startedOn: "2026-01-01", openingCashKobo: null, paused: false } }));
    expect((await savedBusiness(db))?.business?.sells).toBeNull();
    await peek.putMeta(db, "business", JSON.stringify({ business: { name: "Old", startedOn: "2026-01-01", sells: "CARS" } }));
    expect((await savedBusiness(db))?.business?.sells).toBeNull();
  });

  it("reads a damaged row as 'not told yet'", async () => {
    await peek.putMeta(db, "business", "{oops");
    expect(await savedBusiness(db)).toBeNull();
    await peek.putMeta(db, "business", JSON.stringify({ business: { name: 7 } }));
    expect(await savedBusiness(db)).toBeNull();
  });
});
