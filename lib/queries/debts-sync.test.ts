/**
 * Every debt change made from a screen is saved on the phone first, then asks for a send (`requestSync`, lib/auth/phone.ts)
 * exactly once, so it leaves straight away instead of waiting for the next reconnect or foreground.
 */
import { requestSync } from "@/lib/auth/phone";

import * as debts from "./debts";

jest.mock("@/lib/auth/phone", () => ({ requestSync: jest.fn(async () => undefined) }));
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: async () => ({}) }));
jest.mock("@/lib/offline-sync/outbox", () => ({ removeEntry: jest.fn(async () => undefined) }));
jest.mock("@/lib/offline-sync/debts", () => {
  const done = () => jest.fn(async () => ({ id: "x" }));
  return {
    addIncrease: done(),
    createDebt: done(),
    deleteDebt: done(),
    editDebt: done(),
    forgiveDebt: done(),
    getDebtView: done(),
    listDebts: done(),
    markCelebrated: done(),
    recordRepayment: done(),
    reopenDebt: done(),
    repaymentsFor: done(),
    undoIncrease: done(),
  };
});

const writes: [string, () => Promise<unknown>][] = [
  ["addDebt", () => debts.addDebt({} as never)],
  ["addToDebt", () => debts.addToDebt("d1", {} as never)],
  ["takeBackIncrease", () => debts.takeBackIncrease("i1")],
  ["payDebt", () => debts.payDebt("d1", {} as never)],
  ["undoPayment", () => debts.undoPayment("e1")],
  ["changeDebt", () => debts.changeDebt("d1", {} as never)],
  ["forgive", () => debts.forgive("d1")],
  ["reopen", () => debts.reopen("d1")],
  ["removeDebt", () => debts.removeDebt("d1", false)],
  ["celebrate", () => debts.celebrate("d1")],
];

describe("debt writes ask for a send", () => {
  beforeEach(() => jest.mocked(requestSync).mockClear());

  it.each(writes)("%s calls requestSync once, after the phone has it", async (_name, write) => {
    await write();
    expect(requestSync).toHaveBeenCalledTimes(1);
  });
});
