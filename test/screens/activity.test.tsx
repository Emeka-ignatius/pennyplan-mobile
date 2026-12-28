// The Activity screen on a real SQLite diary (better-sqlite3 behind the app's driver): normal, empty, loading, offline and
// problem states, search and filters, and proof that edit and delete + Undo go through the outbox.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { dayKey, todayKey } from "@/components/ui/date-time";
import { __clearAllDrafts } from "@/components/ui/sheet";
import { ToastProvider } from "@/components/ui/toast";
import { homeCopyEnglish as copy } from "@/lib/messages/copy";
import { activityCopyEnglish as words } from "@/lib/messages-native/activity-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry } from "@/lib/offline-sync/outbox";
import { chooseDay, lastDialog, resetDialog } from "@/test/date-dialog";
import { createTestDriver, openTestDiary, peek, type TestDriver } from "@/test/diary";

const mockPush = jest.fn();
const mockNavigate = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), navigate: (...a: unknown[]) => mockNavigate(...a), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (fn: () => void) => jest.requireActual("react").useEffect(fn, [fn]),
}));

let mockDb: () => Promise<PennyPlanDb> = () => new Promise(() => undefined);
jest.mock("@/lib/offline-sync/runtime", () => ({ getDb: () => mockDb() }));

// eslint-disable-next-line import/first
import Activity from "@/app/(app)/(tabs)/activity/index";

// ---- the API, by path (only names come from it; the list never does)
const CATEGORIES = [
  { id: "cat_food", name: "Food", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 1 },
  { id: "cat_transport", name: "Transport", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 2 },
  { id: "cat_airtime_data", name: "Airtime & data", kind: "EXPENSE", parentId: null, icon: null, isDefault: true, sortOrder: 3 },
  { id: "cat_salary_wages", name: "Salary", kind: "INCOME", parentId: null, icon: null, isDefault: true, sortOrder: 4 },
];
const ACCOUNTS = [
  { id: "acc_opay", name: "OPay", type: "WALLET", openingBalanceKobo: null, archivedAt: null, createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "acc_cash", name: "Cash", type: "CASH", openingBalanceKobo: null, archivedAt: null, createdAt: "2026-01-01T00:00:00.000Z" },
];
let online = true;
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = (async (request: Request) => {
    if (!online) throw new TypeError("Network request failed");
    const path = new URL(request.url).pathname;
    if (path === "/v1/categories") return json(CATEGORIES);
    if (path === "/v1/accounts") return json(ACCOUNTS);
    if (path === "/v1/me") return json({ id: "u1", name: "Ada", language: "EN" });
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

// ---- the diary
let driver: TestDriver;
let db: PennyPlanDb;
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const todayAt = (h: number, m = 0) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  // early in the morning "today at 9" is still to come: keep it in the past, still today
  return d.getTime() > Date.now() ? new Date(new Date().setHours(0, 1, 0, 0)).toISOString() : d.toISOString();
};
const yesterdayAt = (h: number) => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};

/** An entry the server already has (synced, nothing in the outbox for it). */
async function synced(input: Parameters<typeof createEntry>[1]) {
  const e = await createEntry(db, input);
  await peek.putEntry(db, { ...e, synced: true });
  await db.sql.run(`DELETE FROM outbox WHERE entry_id = ?`, [e.id]);
  return e;
}

async function seed() {
  const rice = await synced({ type: "EXPENSE", amountKobo: 450_000, note: "Rice", categoryId: "cat_food", accountId: "acc_opay", occurredAt: todayAt(0, 30), source: "VOICE" });
  // saved offline: still in the outbox
  const bus = await createEntry(db, { type: "EXPENSE", amountKobo: 30_000, note: "Bus to work", categoryId: "cat_transport", accountId: "acc_cash", occurredAt: todayAt(0, 20) });
  const paid = await synced({ type: "INCOME", amountKobo: 2_000_000, counterparty: "Chioma", categoryId: "cat_salary_wages", accountId: "acc_opay", occurredAt: yesterdayAt(18) });
  const keke = await synced({ type: "EXPENSE", amountKobo: 60_000, note: "Keke to market", categoryId: "cat_transport", accountId: "acc_cash", occurredAt: yesterdayAt(16) });
  return { rice, bus, paid, keke };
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
  mockParams = {};
  mockPush.mockClear();
  mockNavigate.mockClear();
  __clearAllDrafts();
  resetDialog();
  driver = createTestDriver();
  db = await openTestDiary(driver);
  mockDb = () => Promise.resolve(db);
});
afterEach(async () => {
  await db.close();
});

const outboxFor = async (id: string) => (await peek.outbox(db)).filter((i) => i.entryId === id);

describe("Activity: what it shows", () => {
  it("lists the diary by day, newest first, with day totals and money in", async () => {
    await seed();
    await render(wrap(<Activity />));
    expect(await screen.findByText("Rice")).toBeTruthy();
    expect(screen.getByText(`Today · ₦4,800`)).toBeTruthy();
    expect(screen.getByText(`Yesterday · ₦600`)).toBeTruthy();
    expect(screen.getByText("+₦20,000 in")).toBeTruthy();
    expect(screen.getByText("Chioma")).toBeTruthy();
    expect(screen.getByText(words.allNewestFirst)).toBeTruthy();
  });

  it("the filter chips take only their own height, not the space above and below (no stretched gaps)", async () => {
    await seed();
    await render(wrap(<Activity />));
    await screen.findByText("Rice");
    expect(screen.getByLabelText(words.filtersGroup)).toHaveStyle({ flexGrow: 0 });
  });

  it("an entry still on the phone shows the calm waiting mark, a sent one does not", async () => {
    const { rice, bus } = await seed();
    await render(wrap(<Activity />));
    await screen.findByText("Rice");
    expect(within(screen.getByTestId(`entry-${bus.id}`)).queryByTestId("entry-pending")).toBeTruthy();
    expect(within(screen.getByTestId(`entry-${rice.id}`)).queryByTestId("entry-pending")).toBeNull();
  });

  it("never shows business money on the personal list", async () => {
    await createEntry(db, { type: "INCOME", amountKobo: 900_000, note: "Sold puff-puff", businessKind: "SALE" });
    await seed();
    await render(wrap(<Activity />));
    await screen.findByText("Rice");
    expect(screen.queryByText("Sold puff-puff")).toBeNull();
  });

  it("an empty diary invites the first spend, by voice", async () => {
    await render(wrap(<Activity />));
    expect(await screen.findByText(words.emptyTitle)).toBeTruthy();
    expect(screen.getByText(words.trustLine)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(words.speakLabel));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/add", params: { tab: "speak" } });
  });

  it("shows skeleton rows while the diary opens", async () => {
    mockDb = () => new Promise(() => undefined);
    await render(wrap(<Activity />));
    expect(screen.getByTestId("activity-loading")).toBeTruthy();
  });

  it("with no signal the list still shows everything from the phone", async () => {
    online = false;
    const { bus } = await seed();
    await render(wrap(<Activity />));
    expect(await screen.findByText("Rice")).toBeTruthy();
    expect(screen.getByText("Bus to work")).toBeTruthy();
    expect(within(screen.getByTestId(`entry-${bus.id}`)).getByTestId("entry-pending")).toBeTruthy();
    expect(screen.queryByTestId("activity-problem")).toBeNull();
  });

  it("when the diary can't be opened it says so calmly and can try again", async () => {
    let fail = true;
    mockDb = () => (fail ? Promise.reject(new Error("disk")) : Promise.resolve(db));
    await seed();
    await render(wrap(<Activity />));
    expect(await screen.findByText(words.readProblemTitle)).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByTestId("activity-retry"));
    expect(await screen.findByText("Rice")).toBeTruthy();
  });
});

describe("Activity: search and filters", () => {
  it("search finds by category and totals what matches", async () => {
    await seed();
    await render(wrap(<Activity />));
    await screen.findByText("Rice");
    await fireEvent.changeText(screen.getByTestId("activity-search"), "transport");
    expect(await screen.findByText("2 entries match “transport”")).toBeTruthy();
    expect(screen.getByText("₦900 spent")).toBeTruthy();
    expect(screen.queryByText("Rice")).toBeNull();
    expect(screen.getByText("Bus to work")).toBeTruthy();
  });

  it("nothing matching says so, and Clear filters brings everything back", async () => {
    await seed();
    await render(wrap(<Activity />));
    await screen.findByText("Rice");
    await fireEvent.changeText(screen.getByTestId("activity-search"), "zzz");
    expect(await screen.findByText(copy.noMatchTitle)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("activity-clear-filters"));
    expect(await screen.findByText("Rice")).toBeTruthy();
    expect(screen.getByTestId("activity-search").props.value).toBe("");
  });

  it("a chip filters by channel, and a second tap takes it off", async () => {
    await seed();
    await render(wrap(<Activity />));
    await screen.findByText("Rice");
    await fireEvent.press(await screen.findByTestId("chip-channel-acc_cash"));
    expect(screen.queryByText("Rice")).toBeNull();
    expect(screen.getByText("Keke to market")).toBeTruthy();
    expect(screen.getByTestId("activity-summary")).toHaveTextContent("Cash · ₦900 spent");
    await fireEvent.press(screen.getByTestId("chip-channel-acc_cash"));
    expect(await screen.findByText("Rice")).toBeTruthy();
  });

  it("the filters sheet counts as you pick, and applies several categories at once", async () => {
    await seed();
    await render(wrap(<Activity />));
    await screen.findByText("Rice");
    await fireEvent.press(screen.getByTestId("filters-open"));
    await fireEvent.press(await screen.findByTestId("filters-type-EXPENSE"));
    expect(screen.getByText(words.showEntries(3))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("filters-category-cat_food"));
    expect(screen.getByText(words.showEntries(1))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("filters-category-cat_transport"));
    await fireEvent.press(screen.getByTestId("filters-apply"));
    await waitFor(() => expect(screen.queryByText("Chioma")).toBeNull());
    expect(screen.getByText("Rice")).toBeTruthy();
    expect(screen.getByText("Keke to market")).toBeTruthy();
    expect(screen.getByText(words.filtersChipCount(3))).toBeTruthy();
  });

  it("Pick dates: From and To in Android's date dialog (today or earlier), counted live, then applied and named", async () => {
    await seed();
    await render(wrap(<Activity />));
    await screen.findByText("Rice");
    await fireEvent.press(screen.getByTestId("filters-open"));
    await fireEvent.press(await screen.findByTestId("filters-period-DATES"));
    expect(screen.getByText(words.showEntries(4))).toBeTruthy(); // no day yet: nothing filtered
    await fireEvent.press(screen.getByTestId("filters-from"));
    expect(dayKey(lastDialog()!.maximumDate!)).toBe(todayKey());
    await chooseDay(todayKey(-1));
    await fireEvent.press(screen.getByTestId("filters-to"));
    expect(dayKey(lastDialog()!.minimumDate!)).toBe(todayKey(-1));
    await chooseDay(todayKey(-1));
    expect(screen.getByText(words.showEntries(2))).toBeTruthy();
    await fireEvent.press(screen.getByTestId("filters-apply"));
    await waitFor(() => expect(screen.queryByText("Rice")).toBeNull());
    expect(screen.getByText("Chioma")).toBeTruthy();
    expect(screen.getByText("Keke to market")).toBeTruthy();
    expect(screen.getByText(words.filtersChipCount(1))).toBeTruthy();
  });

  it("a link from Insights opens it already filtered", async () => {
    mockParams = { period: "TODAY", type: "EXPENSE", category: "cat_food" };
    await seed();
    await render(wrap(<Activity />));
    expect(await screen.findByText("Rice")).toBeTruthy();
    expect(screen.queryByText("Bus to work")).toBeNull();
    expect(screen.queryByText("Keke to market")).toBeNull();
  });
});

describe("Activity: entry detail, edit, delete + Undo", () => {
  it("opens an entry with what, where, when, how it was logged and that it is synced", async () => {
    const { rice } = await seed();
    await render(wrap(<Activity />));
    await fireEvent.press(await screen.findByTestId(`entry-${rice.id}`));
    expect(await screen.findByTestId("detail-amount")).toHaveTextContent("₦4,500");
    expect(screen.getByText(words.sources.VOICE)).toBeTruthy();
    expect(screen.getByTestId("detail-sync")).toHaveTextContent(words.syncDone);
  });

  it("an edit is saved on the phone and queued in the outbox, then the toast says so", async () => {
    const { rice } = await seed();
    await render(wrap(<Activity />));
    await fireEvent.press(await screen.findByTestId(`entry-${rice.id}`));
    await fireEvent.press(await screen.findByTestId("detail-edit"));
    await screen.findByTestId("edit-save");
    // 4500 -> 45000 (one more 0), category Food -> Transport, a new note
    await fireEvent.press(screen.getByTestId("key-0"));
    await fireEvent.press(screen.getByTestId("edit-category-cat_transport"));
    await fireEvent.changeText(screen.getByTestId("edit-note"), "Rice, full bag");
    await fireEvent.press(screen.getByTestId("edit-save"));

    expect(await screen.findByText(copy.savedOnPhone)).toBeTruthy();
    const queued = await outboxFor(rice.id);
    expect(queued).toHaveLength(1);
    expect(queued[0].payload).toMatchObject({ id: rice.id, amountKobo: 4_500_000, categoryId: "cat_transport", note: "Rice, full bag", deleted: false });
    expect(await peek.entry(db, rice.id)).toMatchObject({ amountKobo: 4_500_000, synced: false });
    expect(await screen.findByText("Rice, full bag")).toBeTruthy();
  });

  it("a save that can't happen keeps everything typed in the boxes", async () => {
    const { rice } = await seed();
    await render(wrap(<Activity />));
    await fireEvent.press(await screen.findByTestId(`entry-${rice.id}`));
    await fireEvent.press(await screen.findByTestId("detail-edit"));
    await fireEvent.changeText(await screen.findByTestId("edit-note"), "Typed with care");
    await fireEvent.press(screen.getByTestId("key-0"));
    driver.failNext(/INSERT INTO outbox/);
    await fireEvent.press(screen.getByTestId("edit-save"));

    expect(await screen.findByTestId("edit-problem")).toHaveTextContent(words.saveProblem);
    expect(screen.getByTestId("edit-note").props.value).toBe("Typed with care");
    expect(screen.getByTestId("keypad-amount")).toHaveTextContent("₦45,000");
    expect(await outboxFor(rice.id)).toHaveLength(0);
    expect(await peek.entry(db, rice.id)).toMatchObject({ amountKobo: 450_000, note: "Rice" });
  });

  it("the day can be moved to an earlier one (never the future); it goes through the outbox and keeps its time of day", async () => {
    const { keke } = await seed(); // yesterday at 16:00
    await render(wrap(<Activity />));
    await fireEvent.press(await screen.findByTestId(`entry-${keke.id}`));
    await fireEvent.press(await screen.findByTestId("detail-edit"));
    await fireEvent.press(await screen.findByTestId("edit-day"));
    expect(dayKey(lastDialog()!.maximumDate!)).toBe(todayKey());
    expect(dayKey(lastDialog()!.value)).toBe(todayKey(-1));
    const target = todayKey(-3);
    await chooseDay(target);
    expect(screen.getByTestId("edit-day").props.accessibilityValue.text).toMatch(/16:00/);
    await fireEvent.press(screen.getByTestId("edit-save"));

    expect(await screen.findByText(copy.savedOnPhone)).toBeTruthy();
    const queued = await outboxFor(keke.id);
    expect(queued).toHaveLength(1);
    const at = new Date(queued[0].payload.occurredAt as string);
    expect(dayKey(at)).toBe(target);
    expect([at.getHours(), at.getMinutes()]).toEqual([16, 0]);
    expect(dayKey(new Date((await peek.entry(db, keke.id))!.occurredAt))).toBe(target);
  });

  it("the same day sends the moment unchanged", async () => {
    const { keke } = await seed();
    await render(wrap(<Activity />));
    await fireEvent.press(await screen.findByTestId(`entry-${keke.id}`));
    await fireEvent.press(await screen.findByTestId("detail-edit"));
    await fireEvent.changeText(await screen.findByTestId("edit-note"), "Keke, there and back");
    await fireEvent.press(screen.getByTestId("edit-save"));
    await screen.findByText(copy.savedOnPhone);
    expect((await outboxFor(keke.id))[0].payload.occurredAt).toBe(keke.occurredAt);
  });

  it("a picked day stays in the sheet when the save can't happen", async () => {
    const { keke } = await seed();
    await render(wrap(<Activity />));
    await fireEvent.press(await screen.findByTestId(`entry-${keke.id}`));
    await fireEvent.press(await screen.findByTestId("detail-edit"));
    await fireEvent.press(await screen.findByTestId("edit-day"));
    await chooseDay(todayKey(-5));
    driver.failNext(/INSERT INTO outbox/);
    await fireEvent.press(screen.getByTestId("edit-save"));
    expect(await screen.findByTestId("edit-problem")).toHaveTextContent(words.saveProblem);
    await fireEvent.press(screen.getByTestId("edit-day"));
    expect(dayKey(lastDialog()!.value)).toBe(todayKey(-5));
    expect(await outboxFor(keke.id)).toHaveLength(0);
    expect((await peek.entry(db, keke.id))!.occurredAt).toBe(keke.occurredAt);
  });

  it("an untouched amount with kobo is kept exactly", async () => {
    const e = await synced({ type: "EXPENSE", amountKobo: 150_050, note: "Pure water", occurredAt: hoursAgo(0.1) });
    await render(wrap(<Activity />));
    await fireEvent.press(await screen.findByTestId(`entry-${e.id}`));
    await fireEvent.press(await screen.findByTestId("detail-edit"));
    await fireEvent.changeText(await screen.findByTestId("edit-note"), "Pure water, 2 bags");
    await fireEvent.press(screen.getByTestId("edit-save"));
    await screen.findByText(copy.savedOnPhone);
    expect((await outboxFor(e.id))[0].payload.amountKobo).toBe(150_050);
  });

  it("delete goes through the outbox at once, and Undo brings it back the same way", async () => {
    const { rice } = await seed();
    await render(wrap(<Activity />));
    await fireEvent.press(await screen.findByTestId(`entry-${rice.id}`));
    await fireEvent.press(await screen.findByTestId("detail-delete"));

    expect(await screen.findByText("Entry deleted · Rice ₦4,500")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId(`entry-${rice.id}`)).toBeNull());
    let queued = await outboxFor(rice.id);
    expect(queued.map((q) => q.payload.deleted)).toEqual([true]);
    expect((await peek.entry(db, rice.id))?.deleted).toBe(true);

    await fireEvent.press(screen.getByTestId("toast-action"));
    expect(await screen.findByTestId(`entry-${rice.id}`)).toBeTruthy();
    queued = await outboxFor(rice.id);
    expect(queued.map((q) => q.payload.deleted)).toEqual([true, false]);
    expect((await peek.entry(db, rice.id))?.deleted).toBe(false);
  });

  it("a withdrawal's personal side opens read-only: no Edit, no Delete", async () => {
    const twin = await synced({ type: "INCOME", amountKobo: 500_000, note: "From the shop", categoryId: "cat_from_my_business", occurredAt: hoursAgo(0.1) });
    await render(wrap(<Activity />));
    await fireEvent.press(await screen.findByTestId(`entry-${twin.id}`));
    expect(await screen.findByText(words.twinNote)).toBeTruthy();
    expect(screen.queryByTestId("detail-edit")).toBeNull();
    expect(screen.queryByTestId("detail-delete")).toBeNull();
  });

  it("an entry opened from a link that is gone says so, calmly", async () => {
    mockParams = { entry: "not-here" };
    await seed();
    await render(wrap(<Activity />));
    expect(await screen.findByText(words.entryGone)).toBeTruthy();
    await act(async () => undefined);
    expect(screen.queryByTestId("detail-amount")).toBeNull();
  });
});
