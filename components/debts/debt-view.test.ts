import { computeDebt } from "@/lib/debts/debt-math";
import { debtsCopy as d } from "@/lib/messages/debts-copy";
import { debtsNativeCopyEnglish as n } from "@/lib/messages-native/debts-copy";
import type { LocalDebt, LocalIncrease } from "@/lib/offline-sync/db";
import type { DebtView } from "@/lib/offline-sync/debts";

import { daysUntil, dueFromChoice, dueLabel, dueOnFor, findOpenSameName, groupDebts, historyRows, isWaiting, needingMoment, pageSummary, paidPercent, shortDay } from "./debt-view";

const debt = (over: Partial<LocalDebt> = {}): LocalDebt => ({
  id: "d1",
  direction: "I_OWE",
  personName: "Tunde",
  initialKobo: 5_000_000,
  dueOn: null,
  note: null,
  forgivenAt: null,
  celebratedAt: null,
  clientUpdatedAt: "2026-12-01T00:00:00.000Z",
  deleted: false,
  synced: true,
  ...over,
});

function view(over: Partial<LocalDebt> = {}, paid: { amountKobo: number; at: string }[] = [], more: Partial<LocalIncrease>[] = []): DebtView {
  const d0 = debt(over);
  const increases = more.map((m, i) => ({ id: `i${i}`, debtId: d0.id, amountKobo: 0, addedOn: "2026-12-10", note: null, clientUpdatedAt: "x", deleted: false, synced: true, ...m }));
  const figures = computeDebt(
    { initialKobo: d0.initialKobo, forgivenAt: d0.forgivenAt ? new Date(d0.forgivenAt) : null },
    increases.map((i) => i.amountKobo),
    paid.map((p) => ({ amountKobo: p.amountKobo, occurredAt: new Date(p.at) })),
  );
  return { debt: d0, increases, figures };
}

const NOW = new Date(2026, 11, 26, 10, 0, 0); // 26 Dec 2026, local time

describe("debt view", () => {
  it("writes days with the copy's month names", () => {
    expect(shortDay("2027-01-15", n)).toBe("15 Jan");
    expect(shortDay("2026-12-05", n)).toBe("5 Dec");
  });

  it("counts calendar days to the due day and says it kindly, never 'overdue'", () => {
    expect(daysUntil("2026-12-26", NOW)).toBe(0);
    expect(dueLabel(null, d, n, NOW)).toBeNull();
    expect(dueLabel("2026-12-26", d, n, NOW)).toBe("Due today");
    expect(dueLabel("2026-12-27", d, n, NOW)).toBe("Due tomorrow");
    expect(dueLabel("2026-12-31", d, n, NOW)).toBe("Due in 5 days");
    expect(dueLabel("2027-03-15", d, n, NOW)).toBe("Due 15 Mar");
    expect(dueLabel("2026-12-20", d, n, NOW)).toBe("Was due 20 Dec");
  });

  it("rounds the paid share down, so 100% is only ever true", () => {
    expect(paidPercent(4_999_999, 5_000_000)).toBe(99);
    expect(paidPercent(2_000_000, 5_000_000)).toBe(40);
    expect(paidPercent(6_000_000, 5_000_000)).toBe(100);
    expect(paidPercent(1, 0)).toBe(0);
  });

  it("groups open (earliest due first, then smallest left), cleared (newest first) and forgiven", () => {
    const tunde = view({ id: "t", personName: "Tunde", dueOn: "2027-01-15" }, [{ amountKobo: 2_000_000, at: "2026-12-06T10:00:00Z" }]);
    const chioma = view({ id: "c", personName: "Chioma", initialKobo: 2_000_000, dueOn: "2026-12-31" }, [{ amountKobo: 500_000, at: "2026-12-06T10:00:00Z" }]);
    const ngozi = view({ id: "n", personName: "Mama Ngozi", initialKobo: 2_500_000 }, [{ amountKobo: 2_500_000, at: "2026-12-20T10:00:00Z" }]);
    const ada = view({ id: "a", personName: "Ada", forgivenAt: "2026-12-01T00:00:00Z" });
    const g = groupDebts([tunde, ngozi, ada, chioma]);
    expect(g.open.map((v) => v.debt.id)).toEqual(["c", "t"]);
    expect(g.cleared.map((v) => v.debt.id)).toEqual(["n"]);
    expect(g.forgiven.map((v) => v.debt.id)).toEqual(["a"]);
    // owed, paid and left count open debts only (the web's summarise)
    expect(pageSummary([tunde, ngozi, ada, chioma])).toEqual({ owedKobo: 7_000_000, paidKobo: 2_500_000, remainingKobo: 4_500_000, openCount: 2 });
  });

  it("finds an open debt with the same name, ignoring case and spaces, but not a cleared one", () => {
    const list = [view({ personName: "Tunde " }), view({ id: "x", personName: "Ada", initialKobo: 100 }, [{ amountKobo: 100, at: "2026-12-01T00:00:00Z" }])];
    expect(findOpenSameName(list, "  tunde")?.debt.personName).toBe("Tunde ");
    expect(findOpenSameName(list, "ada")).toBeNull();
    expect(findOpenSameName(list, "")).toBeNull();
  });

  it("needs a moment only for a cleared debt whose moment was never shown", () => {
    const cleared = view({ id: "a", initialKobo: 100 }, [{ amountKobo: 100, at: "2026-12-01T00:00:00Z" }]);
    const shown = view({ id: "b", initialKobo: 100, celebratedAt: "2026-12-02T00:00:00Z" }, [{ amountKobo: 100, at: "2026-12-01T00:00:00Z" }]);
    const forgiven = view({ id: "c", forgivenAt: "2026-12-01T00:00:00Z" });
    expect(needingMoment([cleared, shown, forgiven, view()]).map((v) => v.debt.id)).toEqual(["a"]);
  });

  it("marks a debt waiting while it or a 'borrowed more' row is not sent", () => {
    expect(isWaiting(view())).toBe(false);
    expect(isWaiting(view({ synced: false }))).toBe(true);
    expect(isWaiting(view({}, [], [{ amountKobo: 100, synced: false }]))).toBe(true);
  });

  it("turns the due presets into plain days on the calendar", () => {
    expect(dueFromChoice("none", NOW)).toBeNull();
    expect(dueFromChoice("week", NOW)).toBe("2027-01-02");
    expect(dueFromChoice("twoWeeks", NOW)).toBe("2027-01-09");
    expect(dueFromChoice("month", NOW)).toBe("2027-01-26");
    expect(dueFromChoice("threeMonths", NOW)).toBe("2027-03-26");
  });

  it("a due choice saves a preset's day, a picked day as it is, or the day already saved", () => {
    expect(dueOnFor("week", "2027-02-01", NOW)).toBe("2027-01-02");
    expect(dueOnFor("2027-01-15", null, NOW)).toBe("2027-01-15");
    expect(dueOnFor("keep", "2027-02-01", NOW)).toBe("2027-02-01");
    expect(dueOnFor("none", "2027-02-01", NOW)).toBeNull();
    expect(dueOnFor("2027-02-30", null, NOW)).toBeNull();
  });

  it("lists payments and 'borrowed more' newest first", () => {
    const v = view({}, [], [{ id: "m1", amountKobo: 100_000, addedOn: "2026-12-10" }]);
    const rows = historyRows(
      v,
      [
        { id: "p1", amountKobo: 1_000_000, occurredAt: new Date(2026, 11, 20, 9).toISOString(), accountId: "acc_opay", synced: true },
        { id: "p2", amountKobo: 1_000_000, occurredAt: new Date(2026, 11, 6, 9).toISOString(), accountId: null, synced: false },
      ],
      n,
    );
    expect(rows.map((r) => [r.kind, r.id, r.date])).toEqual([
      ["paid", "p1", "20 Dec"],
      ["more", "m1", "10 Dec"],
      ["paid", "p2", "6 Dec"],
    ]);
  });
});
