// My Debts on a real SQLite diary (better-sqlite3 behind the app's driver): the list, one debt, record a payment and the cleared
// moment, in normal, empty, loading, offline and problem states. Proves every change is saved on the phone with a client UUID and
// queued in the outbox (debts in the debt outbox, a payment as an entry carrying the debt's id) before any network call.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { __resetMoments } from "@/components/debts/moments";
import { __clearAllDrafts } from "@/components/ui/sheet";
import { ToastProvider } from "@/components/ui/toast";
import { homeCopyEnglish as copy } from "@/lib/messages/copy";
import { debtsCopy as d } from "@/lib/messages/debts-copy";
import { debtsNativeCopyEnglish as n } from "@/lib/messages-native/debts-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createDebt, localDay, recordRepayment } from "@/lib/offline-sync/debts";
import { chooseDay, dialogCount, lastDialog, resetDialog } from "@/test/date-dialog";
import { createTestDriver, openTestDiary, peek } from "@/test/diary";

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: (...a: unknown[]) => mockBack(...a), replace: (...a: unknown[]) => mockReplace(...a), navigate: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (fn: () => void) => jest.requireActual("react").useEffect(fn, [fn]),
}));

let mockDb: () => Promise<PennyPlanDb> = () => new Promise(() => undefined);
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: () => mockDb() }));

/* eslint-disable import/first */
import Debts from "@/app/(app)/debts/index";
import Debt from "@/app/(app)/debts/[id]";
import DebtCleared from "@/app/(app)/debts/cleared";
/* eslint-enable import/first */

// ---- the API: only names come from it (the money places); debts never do
const ACCOUNTS = [
  { id: "acc_opay", name: "OPay", type: "WALLET", openingBalanceKobo: null, archivedAt: null, createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "acc_cash", name: "Cash", type: "CASH", openingBalanceKobo: null, archivedAt: null, createdAt: "2026-01-01T00:00:00.000Z" },
];
let online = true;
let meLang = "EN";
let paths: string[] = [];
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = (async (request: Request) => {
    const path = new URL(request.url).pathname;
    paths.push(`${request.method} ${path}`);
    if (!online) throw new TypeError("Network request failed");
    if (path === "/v1/accounts") return json(ACCOUNTS);
    if (path === "/v1/me") return json({ id: "u1", name: "Ada", language: meLang });
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

let db: PennyPlanDb;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const daysFromToday = (n: number) => {
  const t = new Date();
  return localDay(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n));
};
const dayAt = (y: number, m: number, d0: number) => new Date(y, m - 1, d0, 10).toISOString();
/** Paths the app reached that are not just names (anything to do with debts, entries or sync). */
const dataCalls = () => paths.filter((p) => !p.endsWith("/v1/accounts") && !p.endsWith("/v1/me"));

/** As if the server already has it: no outbox rows, marked sent. */
async function sent(id: string) {
  await peek.setDebtSynced(db, id);
  await db.sql.run(`DELETE FROM debt_outbox WHERE item_id = ?`, [id]);
}

/** The artboard: Tunde ₦50,000 (₦20,000 paid, due in 20 days), Chioma ₦20,000 (₦5,000 paid, due in 5 days), Mama Ngozi cleared. */
async function seed() {
  const tunde = await createDebt(db, { personName: "Tunde", initialKobo: 5_000_000, dueOn: daysFromToday(20), note: "for shop rent top-up" });
  const p1 = await recordRepayment(db, tunde.id, { amountKobo: 1_000_000, occurredAt: dayAt(2026, 12, 6), accountId: "acc_cash" });
  const p2 = await recordRepayment(db, tunde.id, { amountKobo: 1_000_000, occurredAt: dayAt(2026, 12, 20), accountId: "acc_opay" });
  const chioma = await createDebt(db, { personName: "Chioma", initialKobo: 2_000_000, dueOn: daysFromToday(5) });
  await recordRepayment(db, chioma.id, { amountKobo: 500_000, occurredAt: dayAt(2026, 12, 10) });
  const ngozi = await createDebt(db, { personName: "Mama Ngozi", initialKobo: 2_500_000 });
  await recordRepayment(db, ngozi.id, { amountKobo: 2_500_000, occurredAt: dayAt(2026, 12, 20) });
  await db.sql.run(`UPDATE debts SET celebrated_at = ? WHERE id = ?`, ["2026-12-20T12:00:00.000Z", ngozi.id]);
  for (const x of [tunde, chioma, ngozi]) await sent(x.id);
  await db.sql.run(`UPDATE entries SET synced = 1`);
  await peek.clearOutbox(db);
  return { tunde, chioma, ngozi, p1, p2 };
}

const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
function wrap(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ToastProvider>{ui}</ToastProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

beforeEach(async () => {
  online = true;
  meLang = "EN";
  paths = [];
  mockParams = {};
  mockPush.mockClear();
  mockBack.mockClear();
  mockReplace.mockClear();
  __clearAllDrafts();
  __resetMoments();
  resetDialog();
  db = await openTestDiary(createTestDriver());
  mockDb = () => Promise.resolve(db);
});
afterEach(async () => {
  await db.close();
});

async function keys(...k: string[]) {
  for (const key of k) await fireEvent.press(screen.getByTestId(`key-${key}`));
}

describe("My Debts: the list", () => {
  it("shows what is left in all, each person still to clear (earliest due first), and the cleared ones", async () => {
    const { tunde, chioma, ngozi } = await seed();
    await render(wrap(<Debts />));
    const summary = await screen.findByTestId("debts-summary");
    expect(within(summary).getByText("₦45,000")).toBeTruthy();
    expect(within(summary).getByText("₦70,000")).toBeTruthy(); // owed
    expect(within(summary).getByText("₦25,000")).toBeTruthy(); // paid
    expect(within(summary).getByText(n.stillToClear(2))).toBeTruthy();
    expect(screen.getAllByTestId(/^debt-row-/).map((el) => el.props.testID)).toEqual([`debt-row-${chioma.id}`, `debt-row-${tunde.id}`, `debt-row-${ngozi.id}`]);
    const chiomaRow = screen.getByTestId(`debt-row-${chioma.id}`);
    expect(within(chiomaRow).getByText("Due in 5 days")).toBeTruthy();
    expect(within(chiomaRow).getByText("₦15,000 left")).toBeTruthy();
    expect(within(chiomaRow).getByText("of ₦20,000")).toBeTruthy();
    expect(within(chiomaRow).getAllByText("25% paid").length).toBeGreaterThan(0);
    expect(within(screen.getByTestId(`debt-row-${ngozi.id}`)).getByText(n.clearedLine("20 Dec", "₦25,000"))).toBeTruthy();
    expect(screen.getByText(d.announcePrivate)).toBeTruthy();
    // nothing here waits for the network
    expect(dataCalls()).toEqual([]);
  });

  it("a debt still on the phone shows the calm waiting mark; a sent one does not", async () => {
    const { tunde } = await seed();
    const ada = await createDebt(db, { personName: "Ada", initialKobo: 300_000 });
    await render(wrap(<Debts />));
    expect(await screen.findByTestId(`debt-waiting-${ada.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`debt-waiting-${tunde.id}`)).toBeNull();
  });

  it("with no debts, says what the page is for and offers Add", async () => {
    await render(wrap(<Debts />));
    expect(await screen.findByTestId("debts-empty")).toBeTruthy();
    expect(screen.getByText(d.emptyTitle)).toBeTruthy();
    expect(screen.getByText(d.recordOnly)).toBeTruthy();
  });

  it("speaks Pidgin when the person chose it", async () => {
    meLang = "PCM";
    await render(wrap(<Debts />));
    expect(await screen.findByText("Wetin I dey owe")).toBeTruthy();
    expect(await screen.findByText("Nothing dey here yet")).toBeTruthy();
  });

  it("shows quiet blocks while the diary opens", async () => {
    mockDb = () => new Promise(() => undefined);
    await render(wrap(<Debts />));
    expect(screen.getByTestId("debts-loading")).toBeTruthy();
  });

  it("when the diary cannot be read, says the debts are safe and tries again", async () => {
    let fail = true;
    mockDb = () => (fail ? Promise.reject(new Error("disk")) : Promise.resolve(db));
    await render(wrap(<Debts />));
    expect(await screen.findByTestId("debts-problem")).toBeTruthy();
    expect(screen.getByText(n.readProblemTitle)).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByTestId("debts-retry"));
    expect(await screen.findByTestId("debts-empty")).toBeTruthy();
  });

  it("opens a debt's page from its row", async () => {
    const { tunde } = await seed();
    await render(wrap(<Debts />));
    await fireEvent.press(await screen.findByTestId(`debt-row-${tunde.id}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/debts/[id]", params: { id: tunde.id } });
  });

  it("a cleared debt whose moment was never shown opens the moment once", async () => {
    const ada = await createDebt(db, { personName: "Ada", initialKobo: 300_000 });
    await recordRepayment(db, ada.id, { amountKobo: 300_000 });
    await render(wrap(<Debts />));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: "/debts/cleared", params: { id: ada.id } }));
    expect(mockPush).toHaveBeenCalledTimes(1);
  });
});

describe("My Debts: adding a debt", () => {
  it("saves on the phone with a client UUID and queues it, before (and without) any network call, with no signal", async () => {
    online = false;
    await render(wrap(<Debts />));
    await fireEvent.press(await screen.findByTestId("debts-add"));
    await fireEvent.changeText(screen.getByTestId("debt-who"), "Tunde");
    await keys("5", "0", "k");
    expect(screen.getByTestId("keypad-amount").props.children).toBe("₦50,000");
    await fireEvent.press(screen.getByTestId("debt-due-week"));
    await fireEvent.changeText(screen.getByTestId("debt-note"), "for shop rent");
    await fireEvent.press(screen.getByTestId("debt-save"));
    expect(await screen.findByText(d.debtSaved)).toBeTruthy();

    const queued = await peek.debtOutbox(db);
    expect(queued).toHaveLength(1);
    expect(queued[0].itemId).toMatch(UUID);
    expect(queued[0].payload).toMatchObject({ kind: "debt", id: queued[0].itemId, personName: "Tunde", initialKobo: 5_000_000, dueOn: daysFromToday(7), note: "for shop rent", direction: "I_OWE" });
    expect(await peek.debt(db, queued[0].itemId)).toMatchObject({ personName: "Tunde", synced: false });
    expect(await peek.entryCount(db)).toBe(0); // borrowing is not spending
    expect(dataCalls()).toEqual([]);
    // and the list shows it at once, waiting to send
    expect(await screen.findByTestId(`debt-waiting-${queued[0].itemId}`)).toBeTruthy();
  });

  it("'Pick a date' opens Android's date dialog from today on; the day chosen is saved and shown", async () => {
    await render(wrap(<Debts />));
    await fireEvent.press(await screen.findByTestId("debts-add"));
    await fireEvent.changeText(screen.getByTestId("debt-who"), "Bisi");
    await keys("5", "0", "0", "0");
    expect(screen.getByTestId("debt-due-pick")).toHaveTextContent(n.pickDate);
    await fireEvent.press(screen.getByTestId("debt-due-pick"));
    expect(dialogCount()).toBe(1);
    expect(lastDialog()!.minimumDate).toBeInstanceOf(Date);
    expect(localDay(lastDialog()!.minimumDate!)).toBe(daysFromToday(0));
    const day = daysFromToday(45);
    await chooseDay(day);
    const [, m, dd] = day.split("-").map(Number);
    expect(screen.getByTestId("debt-due-pick")).toHaveTextContent(`${dd} ${n.months[m! - 1]}`);
    expect(screen.getByTestId("debt-due-pick").props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId("debt-due-none").props.accessibilityState.selected).toBe(false);
    await fireEvent.press(screen.getByTestId("debt-save"));
    expect(await screen.findByText(d.debtSaved)).toBeTruthy();
    const queued = await peek.debtOutbox(db);
    expect(queued[0].payload).toMatchObject({ personName: "Bisi", dueOn: day });
    expect(await peek.debt(db, queued[0].itemId)).toMatchObject({ dueOn: day });
    // and the list says when it is due
    expect(await screen.findByText(new RegExp(`${dd} ${n.months[m! - 1]}`))).toBeTruthy();
  });

  it("the same name asks once, and 'Add to it' adds to that debt instead of a second one", async () => {
    const { tunde } = await seed();
    await render(wrap(<Debts />));
    await fireEvent.press(await screen.findByTestId("debts-add"));
    await fireEvent.changeText(screen.getByTestId("debt-who"), " tunde");
    await keys("5", "k");
    await fireEvent.press(screen.getByTestId("debt-save"));
    expect(await screen.findByText(d.exists("Tunde"))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("debt-exists-add"));
    await waitFor(async () => expect(await peek.debtOutbox(db)).toHaveLength(1));
    const [item] = await peek.debtOutbox(db);
    expect(item.payload).toMatchObject({ kind: "increase", debtId: tunde.id, amountKobo: 500_000 });
    expect(item.itemId).toMatch(UUID);
    expect(await peek.debtCount(db)).toBe(3);
  });

  it("a name that is too short says what to write, and keeps the amount typed", async () => {
    await render(wrap(<Debts />));
    await fireEvent.press(await screen.findByTestId("debts-add"));
    await fireEvent.changeText(screen.getByTestId("debt-who"), "T");
    await keys("2", "k");
    await fireEvent.press(screen.getByTestId("debt-save"));
    expect(await screen.findByText(d.problems.name)).toBeTruthy();
    expect(screen.getByTestId("keypad-amount").props.children).toBe("₦2,000");
    expect(await peek.debtOutboxCount(db)).toBe(0);
  });
});

describe("My Debts: one debt", () => {
  it("shows what is left of what, how far through, when it is due, the note and the history with where it was paid from", async () => {
    const { tunde, p1, p2 } = await seed();
    mockParams = { id: tunde.id };
    await render(wrap(<Debt />));
    expect(await screen.findByTestId("debt-left")).toBeTruthy();
    expect(screen.getByTestId("debt-left").props.children).toBe("₦30,000");
    expect(screen.getByText(d.ofTotal("₦50,000"))).toBeTruthy();
    expect(screen.getByText(n.paidLine(40, "₦20,000"))).toBeTruthy();
    expect(screen.getByText("Due in 20 days")).toBeTruthy();
    expect(screen.getByText(n.noteLine("for shop rent top-up"))).toBeTruthy();
    expect(await within(screen.getByTestId(`history-${p2.id}`)).findByText("20 Dec · OPay")).toBeTruthy();
    expect(within(screen.getByTestId(`history-${p1.id}`)).getByText("6 Dec · Cash")).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`history-${p2.id}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/activity", params: { entry: p2.id } });
  });

  it("records a payment as ONE entry carrying the debt's id, through the outbox, then Undo deletes it the same way", async () => {
    const { tunde } = await seed();
    online = false;
    mockParams = { id: tunde.id };
    await render(wrap(<Debt />));
    await fireEvent.press(await screen.findByTestId("debt-record-payment"));
    await keys("1", "0", "k");
    expect(screen.getByTestId("debt-left-after").props.children).toBe("₦20,000");
    await fireEvent.press(screen.getByTestId("debt-pay-save"));
    expect(await screen.findByText(d.paymentSaved("Tunde", "₦20,000"))).toBeTruthy();

    const queued = await peek.outbox(db);
    expect(queued).toHaveLength(1);
    expect(queued[0].entryId).toMatch(UUID);
    expect(queued[0].payload).toMatchObject({ id: queued[0].entryId, type: "EXPENSE", amountKobo: 1_000_000, debtId: tunde.id, counterparty: "Tunde" });
    expect(dataCalls()).toEqual([]);
    expect((await screen.findAllByText(n.paidLine(60, "₦30,000"))).length).toBe(1);

    await fireEvent.press(screen.getByTestId("toast-action"));
    await waitFor(async () => expect((await peek.entry(db, queued[0].entryId))?.deleted).toBe(true));
    // the deletion is queued too (last write wins on the server); nothing was sent
    expect((await peek.outbox(db)).at(-1)?.payload).toMatchObject({ id: queued[0].entryId, deleted: true });
    expect(dataCalls()).toEqual([]);
  });

  it("the money place picked is saved on the payment", async () => {
    const { tunde } = await seed();
    mockParams = { id: tunde.id };
    await render(wrap(<Debt />));
    await fireEvent.press(await screen.findByTestId("debt-record-payment"));
    await fireEvent.press(await screen.findByTestId("debt-pay-from-acc_opay"));
    await keys("5", "k");
    await fireEvent.press(screen.getByTestId("debt-pay-save"));
    await waitFor(async () => expect(await peek.outbox(db)).toHaveLength(1));
    expect((await peek.outbox(db))[0].payload).toMatchObject({ accountId: "acc_opay", amountKobo: 500_000 });
  });

  it("more than what is left asks once; 'Record ₦30,000' saves only what is left", async () => {
    const { tunde } = await seed();
    mockParams = { id: tunde.id };
    await render(wrap(<Debt />));
    await fireEvent.press(await screen.findByTestId("debt-record-payment"));
    await keys("4", "0", "k");
    await fireEvent.press(screen.getByTestId("debt-pay-save"));
    expect(await screen.findByText(d.overpay("₦30,000"))).toBeTruthy();
    expect(await peek.outboxCount(db)).toBe(0);
    await fireEvent.press(screen.getByTestId("debt-overpay-left"));
    await waitFor(async () => expect(await peek.outbox(db)).toHaveLength(1));
    expect((await peek.outbox(db))[0].payload).toMatchObject({ amountKobo: 3_000_000 });
  });

  it("'Pay all' clears it and opens the cleared moment", async () => {
    const { tunde } = await seed();
    mockParams = { id: tunde.id };
    await render(wrap(<Debt />));
    await fireEvent.press(await screen.findByTestId("debt-record-payment"));
    await fireEvent.press(screen.getByTestId("debt-pay-all"));
    expect(screen.getByTestId("debt-left-after").props.children).toBe(n.allClearedShort);
    await fireEvent.press(screen.getByTestId("debt-pay-save"));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: "/debts/cleared", params: { id: tunde.id } }));
    expect(await screen.findByText(d.paymentSavedCleared("Tunde"))).toBeTruthy();
  });

  it("Mark as forgiven closes it (queued), and Reopen opens it again", async () => {
    const { tunde } = await seed();
    mockParams = { id: tunde.id };
    await render(wrap(<Debt />));
    await fireEvent.press(await screen.findByTestId("debt-more"));
    await fireEvent.press(screen.getByTestId("debt-more-forgive"));
    expect(screen.getByText(d.forgiveBody("₦30,000"))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("debt-forgive-yes"));
    await waitFor(async () => expect((await peek.debt(db, tunde.id))?.forgivenAt).not.toBeNull());
    expect((await peek.debtOutbox(db))[0].payload).toMatchObject({ kind: "debt", id: tunde.id });
    expect(await screen.findByText(d.forgiven)).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("debt-record-payment")).toBeNull());

    await fireEvent.press(screen.getByTestId("debt-more"));
    await fireEvent.press(screen.getByTestId("debt-more-reopen"));
    await waitFor(async () => expect((await peek.debt(db, tunde.id))?.forgivenAt).toBeNull());
  });

  it("Borrowed more adds to what is owed, and 'Take that back' undoes it", async () => {
    const { tunde } = await seed();
    mockParams = { id: tunde.id };
    await render(wrap(<Debt />));
    await fireEvent.press(await screen.findByTestId("debt-more"));
    await fireEvent.press(screen.getByTestId("debt-more-borrow"));
    await keys("5", "k");
    await fireEvent.press(screen.getByTestId("debt-borrow-save"));
    expect(await screen.findByText(d.moreSaved("₦5,000"))).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("debt-left").props.children).toBe("₦35,000"));
    const [item] = await peek.debtOutbox(db);
    expect(item.payload).toMatchObject({ kind: "increase", debtId: tunde.id, amountKobo: 500_000 });
    await fireEvent.press(screen.getByTestId("toast-action"));
    await waitFor(async () => expect((await peek.increase(db, item.itemId))?.deleted).toBe(true));
  });

  it("Edit changes the name and the due date, through the outbox", async () => {
    const { tunde } = await seed();
    mockParams = { id: tunde.id };
    await render(wrap(<Debt />));
    await fireEvent.press(await screen.findByTestId("debt-more"));
    await fireEvent.press(screen.getByTestId("debt-more-edit"));
    expect(screen.getByTestId("debt-due-keep").props.accessibilityState.selected).toBe(true);
    await fireEvent.changeText(screen.getByTestId("debt-edit-who"), "Tunde B");
    await fireEvent.press(screen.getByTestId("debt-due-none"));
    await fireEvent.press(screen.getByTestId("debt-edit-save"));
    await waitFor(async () => expect((await peek.debt(db, tunde.id))?.personName).toBe("Tunde B"));
    expect((await peek.debt(db, tunde.id))?.dueOn).toBeNull();
    expect(await peek.debtOutboxFor(db, tunde.id)).toBe(1);
  });

  it("Edit: a day picked in the date dialog replaces the saved due date", async () => {
    const { tunde } = await seed();
    mockParams = { id: tunde.id };
    await render(wrap(<Debt />));
    await fireEvent.press(await screen.findByTestId("debt-more"));
    await fireEvent.press(screen.getByTestId("debt-more-edit"));
    await fireEvent.press(screen.getByTestId("debt-due-pick"));
    expect(lastDialog()!.minimumDate).toBeInstanceOf(Date);
    expect(localDay(lastDialog()!.minimumDate!)).toBe(daysFromToday(0));
    await chooseDay(daysFromToday(60));
    expect(screen.getByTestId("debt-due-keep").props.accessibilityState.selected).toBe(false);
    await fireEvent.press(screen.getByTestId("debt-edit-save"));
    await waitFor(async () => expect((await peek.debt(db, tunde.id))?.dueOn).toBe(daysFromToday(60)));
    expect(await peek.debtOutboxFor(db, tunde.id)).toBe(1);
  });

  it("Delete keeps the payments as spending by default, then goes back", async () => {
    const { tunde, p1 } = await seed();
    mockParams = { id: tunde.id };
    await render(wrap(<Debt />));
    await fireEvent.press(await screen.findByTestId("debt-more"));
    await fireEvent.press(screen.getByTestId("debt-more-delete"));
    expect(screen.getByText(d.deleteTitle)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("debt-delete-keep"));
    await waitFor(async () => expect((await peek.debt(db, tunde.id))?.deleted).toBe(true));
    expect(await peek.entry(db, p1.id)).toMatchObject({ deleted: false, debtId: null });
    expect(mockBack).toHaveBeenCalled();
  });

  it("a debt no longer on the phone says so calmly, with a way back", async () => {
    mockParams = { id: "gone" };
    await render(wrap(<Debt />));
    expect(await screen.findByTestId("debt-detail-gone")).toBeTruthy();
    expect(screen.getByText(d.problems.gone)).toBeTruthy();
  });
});

describe("My Debts: the cleared moment", () => {
  it("says it plainly, points to the next one, and remembers it was shown (queued, so no other phone shows it)", async () => {
    const { chioma } = await seed();
    const tunde = await createDebt(db, { personName: "Tunde B", initialKobo: 5_000_000 });
    await recordRepayment(db, tunde.id, { amountKobo: 5_000_000 });
    await peek.clearDebtOutbox(db);
    mockParams = { id: tunde.id };
    await render(wrap(<DebtCleared />));
    expect(await screen.findByText(n.clearedTitle("Tunde B"))).toBeTruthy();
    expect(screen.getByText(n.paidBack("₦50,000"))).toBeTruthy();
    expect(screen.getByTestId("debt-cleared-next").props.children).toBe(n.nextUp("₦15,000", "Chioma"));
    await waitFor(async () => expect((await peek.debt(db, tunde.id))?.celebratedAt).not.toBeNull());
    expect((await peek.debtOutbox(db)).map((i) => i.itemId)).toEqual([tunde.id]);
    void chioma;
    await fireEvent.press(screen.getByTestId("debt-cleared-back"));
    expect(mockReplace).toHaveBeenCalledWith("/debts");
  });

  it("when nothing is left open, says every debt is cleared", async () => {
    const ada = await createDebt(db, { personName: "Ada", initialKobo: 300_000 });
    await recordRepayment(db, ada.id, { amountKobo: 300_000 });
    mockParams = { id: ada.id };
    await render(wrap(<DebtCleared />));
    expect(await screen.findByText(d.allCleared)).toBeTruthy();
  });
});
