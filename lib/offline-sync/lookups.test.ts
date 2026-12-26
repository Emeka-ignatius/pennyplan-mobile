// The category and channel (account) names the phone remembers, so rows show "Food" and "OPay" with no signal (the web keeps them
// in Dexie `meta`). They belong to the phone's owner: cleared with the diary, parked and handed back with the person.
import { openTestDiary, peek } from "@/test/diary";

import type { PennyPlanDb } from "./db";
import { loadLastAccount, loadLookups, saveLastAccount, saveLookups } from "./lookups";
import { createEntry } from "./outbox";
import { bindOwner, clearLocalData, switchOwner } from "./owner";

let db: PennyPlanDb;
beforeEach(async () => {
  db = await openTestDiary();
});
afterEach(async () => {
  await db.close().catch(() => undefined);
});

const food = { id: "cat_food", name: "Food", kind: "EXPENSE" as const, parentId: null };
const salary = { id: "cat_salary", name: "Salary", kind: "INCOME" as const, parentId: null };
const rice = { id: "cat_rice", name: "Rice", kind: "EXPENSE" as const, parentId: "cat_food" };
const opay = { id: "acc_opay", name: "OPay", archived: false };
const oldBank = { id: "acc_old", name: "Old bank", archived: true };

describe("the names the phone remembers", () => {
  it("knows nothing until told, then remembers categories and channels, each on its own", async () => {
    await bindOwner(db, "ada");
    expect(await loadLookups(db)).toEqual({ categories: null, accounts: null });
    expect(await saveLookups(db, "ada", { categories: [food, salary] })).toBe(true);
    expect(await loadLookups(db)).toEqual({ categories: [food, salary], accounts: null });
    expect(await saveLookups(db, "ada", { accounts: [opay, oldBank] })).toBe(true);
    expect(await loadLookups(db)).toEqual({ categories: [food, salary], accounts: [opay, oldBank] }); // the categories are kept
    await saveLookups(db, "ada", { categories: [food] }); // a fresh answer replaces the old copy
    expect((await loadLookups(db)).categories).toEqual([food]);
  });

  it("keeps only the names, never anything else the server sent", async () => {
    await bindOwner(db, "ada");
    await saveLookups(db, "ada", { accounts: [{ ...opay, openingBalanceKobo: 5_000 } as typeof opay] });
    expect(JSON.parse((await peek.meta(db, "accounts")) ?? "")).toEqual([opay]);
  });

  it("never writes another person's names, and never claims an unclaimed phone", async () => {
    expect(await saveLookups(db, "ada", { categories: [food] })).toBe(false); // nobody's phone yet
    expect(await peek.meta(db, "ownerId")).toBeUndefined();
    await bindOwner(db, "ada");
    expect(await saveLookups(db, "tunde", { categories: [salary] })).toBe(false);
    expect(await loadLookups(db)).toEqual({ categories: null, accounts: null });
  });

  it("reads a damaged copy as 'not told yet', and leaves out a damaged row inside a good list", async () => {
    await peek.putMeta(db, "categories", "{oops");
    await peek.putMeta(db, "accounts", JSON.stringify({ not: "a list" }));
    expect(await loadLookups(db)).toEqual({ categories: null, accounts: null });
    await peek.putMeta(db, "categories", JSON.stringify([food, { id: 7 }, { id: "x", name: "X", kind: "SOMETHING" }]));
    expect((await loadLookups(db)).categories).toEqual([food]);
  });

  it("go when the phone is cleared", async () => {
    await bindOwner(db, "ada");
    await saveLookups(db, "ada", { categories: [food], accounts: [opay] });
    await clearLocalData(db);
    expect(await loadLookups(db)).toEqual({ categories: null, accounts: null });
  });

  it("are parked with the person's unsent work when someone else takes the phone, and handed back when they return", async () => {
    await bindOwner(db, "ada");
    await createEntry(db, { type: "EXPENSE", amountKobo: 30_000, categoryId: "cat_food", accountId: "acc_opay" }); // unsent
    await saveLookups(db, "ada", { categories: [food], accounts: [opay] });

    expect(await switchOwner(db, "tunde")).toBe("ok");
    expect(await loadLookups(db)).toEqual({ categories: null, accounts: null }); // Tunde never sees Ada's names
    await saveLookups(db, "tunde", { categories: [salary] });

    expect(await switchOwner(db, "ada")).toBe("ok");
    expect(await loadLookups(db)).toEqual({ categories: [food], accounts: [opay] }); // Ada's own, back with her entry
  });

  it("are not kept for a person with nothing unsent: they refill from the server, like the rest of their diary", async () => {
    await bindOwner(db, "ada");
    await saveLookups(db, "ada", { categories: [food] });
    await switchOwner(db, "tunde");
    expect(await loadLookups(db)).toEqual({ categories: null, accounts: null });
  });

  it("keep a category's parent, so quick add can group; a copy saved without one reads as top level", async () => {
    await bindOwner(db, "ada");
    await saveLookups(db, "ada", { categories: [food, rice] });
    expect((await loadLookups(db)).categories).toEqual([food, rice]);
    await peek.putMeta(db, "categories", JSON.stringify([{ id: "cat_food", name: "Food", kind: "EXPENSE" }])); // written before parents were kept
    expect((await loadLookups(db)).categories).toEqual([food]);
  });
});

describe("the channel used last", () => {
  it("is remembered only for the phone's owner, and never claims an unclaimed phone", async () => {
    expect(await saveLastAccount(db, "ada", "acc_opay")).toBe(false);
    expect(await peek.meta(db, "ownerId")).toBeUndefined();
    await bindOwner(db, "ada");
    expect(await saveLastAccount(db, "tunde", "acc_tunde")).toBe(false);
    expect(await loadLastAccount(db)).toBeNull();
    expect(await saveLastAccount(db, "ada", "acc_opay")).toBe(true);
    expect(await loadLastAccount(db)).toBe("acc_opay");
  });

  it("reads a damaged copy as none, and goes when the phone is cleared", async () => {
    await peek.putMeta(db, "lastAccount", "{oops");
    expect(await loadLastAccount(db)).toBeNull();
    await peek.putMeta(db, "lastAccount", JSON.stringify(7));
    expect(await loadLastAccount(db)).toBeNull();
    await bindOwner(db, "ada");
    await saveLastAccount(db, "ada", "acc_opay");
    await clearLocalData(db);
    expect(await loadLastAccount(db)).toBeNull();
  });
});
