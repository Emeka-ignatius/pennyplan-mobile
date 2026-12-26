import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { ApiProblem } from "@/lib/query/api";

import type { CaptureResponse, FirstDraft } from "./first-spend-draft";
import { logFirstSpend, type LogDeps } from "./first-spend-save";

const db = {} as PennyPlanDb;
const capture = (amountKobo: number | null): CaptureResponse =>
  ({
    id: "cap9",
    draft: { amountKobo, type: "EXPENSE", category: { id: "cat_transport_bus", key: "transport_bus", name: "Bus", matched: "bus" }, accountId: null, accountHint: null, occurredAt: "2026-12-26T09:00:00.000Z", note: "bus", counterparty: null, confidence: 0.9, level: "high", reasons: [], canSave: amountKobo !== null },
  }) as unknown as CaptureResponse;

function deps(read: LogDeps["read"]) {
  const create = jest.fn(async (_db: PennyPlanDb, input: Parameters<LogDeps["create"]>[1]) => ({ id: "e1", ...input }) as never);
  return { read: jest.fn(read), create } as unknown as LogDeps & { read: jest.Mock; create: jest.Mock };
}

describe("Log it", () => {
  it("uses the read-back on screen without reading again, tagged with the one place picked", async () => {
    const d = deps(async () => capture(1));
    const draft: FirstDraft = { captureId: "c1", amountKobo: 50_000, type: "EXPENSE", categoryId: "cat_airtime_data", categoryName: "Airtime", accountId: null, occurredAt: "2026-12-26T09:12:00.000Z", note: "airtime", counterparty: null, confidence: 0.9, offline: false };
    const out = await logFirstSpend({ db, typed: "airtime 500", draft, defaultAccountId: "acc1" }, d);
    expect(out).toEqual({ ok: true, entryId: "e1", captureId: "c1" });
    expect(d.read).not.toHaveBeenCalled();
    expect(d.create).toHaveBeenCalledWith(db, expect.objectContaining({ amountKobo: 50_000, categoryId: "cat_airtime_data", accountId: "acc1", type: "EXPENSE" }));
  });

  it("reads the words when there is no read-back yet", async () => {
    const d = deps(async () => capture(30_000));
    const out = await logFirstSpend({ db, typed: " bus 300 ", draft: null, defaultAccountId: null }, d);
    expect(d.read).toHaveBeenCalledWith("bus 300");
    expect(out).toMatchObject({ ok: true, captureId: "cap9" });
    expect(d.create).toHaveBeenCalledWith(db, expect.objectContaining({ amountKobo: 30_000, categoryId: "cat_transport_bus" }));
  });

  it("with no signal, still saves on the phone from the first amount typed", async () => {
    const d = deps(async () => {
      throw new ApiProblem({ status: 0, offline: true });
    });
    const out = await logFirstSpend({ db, typed: "gave mama 5k", draft: null, defaultAccountId: null }, d);
    expect(out).toEqual({ ok: true, entryId: "e1", captureId: null });
    expect(d.create).toHaveBeenCalledWith(db, expect.objectContaining({ amountKobo: 500_000, note: "gave mama 5k", categoryId: null }));
  });

  it("with no amount anywhere, saves nothing and asks for one", async () => {
    const read = deps(async () => capture(null));
    expect(await logFirstSpend({ db, typed: "airtime", draft: null, defaultAccountId: null }, read)).toEqual({ ok: false, reason: "no-amount" });
    const offline = deps(async () => {
      throw new ApiProblem({ status: 0, offline: true });
    });
    expect(await logFirstSpend({ db, typed: "airtime", draft: null, defaultAccountId: null }, offline)).toEqual({ ok: false, reason: "no-amount" });
    expect(await logFirstSpend({ db, typed: "   ", draft: null, defaultAccountId: null }, offline)).toEqual({ ok: false, reason: "no-amount" });
    expect(read.create).not.toHaveBeenCalled();
    expect(offline.create).not.toHaveBeenCalled();
  });
});
