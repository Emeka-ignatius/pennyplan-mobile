// Entries the server could not take (the owner's phone, 16 Dec 2026: "From Opay", ₦30,000, an expense with "Gifts received").
// On a real SQLite diary: Home's calm "needs a look" card appears and goes, the row's mark is not the waiting one, Settings ›
// On this phone lists waiting and refused with the reason in our own words, and fixing the entry re-sends it through the outbox.
import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { __resetSavedStore } from "@/components/home/saved-store";
import { __clearAllDrafts } from "@/components/ui/sheet";
import { homeCopyEnglish as copy } from "@/lib/messages/copy";
import { BLAME, JARGON } from "@/lib/messages/rules";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { phoneCopyEnglish as words } from "@/lib/messages-native/phone-copy";
import type { LocalEntry, PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry, editEntry } from "@/lib/offline-sync/outbox";
import { syncOutbox } from "@/lib/offline-sync/sync";
import { keys } from "@/lib/query/keys";
import { openTestDiary, peek } from "@/test/diary";

import { CATEGORIES, fakeApi, goodDay, settleScreens, wrap } from "./home-harness";

const mockApi = fakeApi();
const mockDiary: { db: PennyPlanDb | null } = { db: null };
jest.mock("@/lib/offline-sync/runtime", () => ({
  getDb: async () => mockDiary.db,
  subscribeNetwork: (cb: (v: boolean) => void) => {
    cb(true);
    return () => undefined;
  },
  sendNow: jest.fn(),
  startOfflineSync: jest.fn(() => () => undefined),
}));
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { push: (...a: unknown[]) => mockPush(...a), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    useFocusEffect: (cb: () => void) => useEffect(() => cb(), [cb]),
    useLocalSearchParams: () => mockParams,
  };
});
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "1.0.0" } } }));

// eslint-disable-next-line import/first
import Home from "@/app/(app)/(tabs)/home/index";
// eslint-disable-next-line import/first
import Activity from "@/app/(app)/(tabs)/activity/index";
// eslint-disable-next-line import/first
import OnThisPhone from "@/app/(app)/settings/phone";

const GIFTS = { id: "cat_gifts_received", name: "Gifts received", kind: "INCOME", parentId: null, icon: null, isDefault: true, sortOrder: 5 };
const REFUSED = { code: "BAD_REQUEST", message: "Validation failed", details: ["categoryId: this is an income category, but the entry is an expense"] };
const REASON = "Pick a category for spending, or switch this entry to money received.";

const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = mockApi.fetch as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

beforeEach(async () => {
  for (const k of Object.keys(mockApi.routes)) delete mockApi.routes[k];
  mockApi.calls.length = 0;
  goodDay(mockApi);
  mockApi.routes["GET /v1/categories"] = () => ({ status: 200, body: [...CATEGORIES, GIFTS] });
  mockDiary.db = await openTestDiary();
  mockPush.mockClear();
  mockParams = {};
  __clearAllDrafts();
  __resetSavedStore();
});
afterEach(async () => {
  await settleScreens();
  await mockDiary.db?.close().catch(() => undefined);
});

/** The owner's entry, as the old phone saved it (no categories list on the phone, so no guard), then refused by the server. */
async function refusedEntry(): Promise<LocalEntry> {
  const db = mockDiary.db!;
  const e = await createEntry(db, { type: "EXPENSE", amountKobo: 3_000_000, categoryId: "cat_gifts_received", note: "From Opay", counterparty: "Opay", source: "ALERT", confidence: 0.72, occurredAt: new Date().toISOString() });
  await syncOutbox(db, async (batch) => ({ status: 200, results: batch.map((x) => ({ id: x.id, status: "rejected" as const, error: REFUSED })) }));
  expect((await peek.outbox(db)).map((o) => o.status)).toEqual(["rejected"]);
  return e;
}

/** The server takes whatever is queued. */
const serverTakesIt = () => syncOutbox(mockDiary.db!, async (batch) => ({ status: 200, results: batch.map((x) => ({ id: x.id, status: "created" as const })) }));

const noServerWords = () => {
  for (const text of ["BAD_REQUEST", "Validation failed", "categoryId", "income category, but"]) expect(screen.queryByText(text, { exact: false })).toBeNull();
};

describe("Home: the 'needs a look' card", () => {
  it("nothing refused: no card", async () => {
    await createEntry(mockDiary.db!, { type: "EXPENSE", amountKobo: 30000, note: "bus" });
    await render(wrap(<Home />));
    expect(await screen.findByTestId("today-list")).toBeTruthy();
    expect(screen.getByTestId("entry-pending")).toBeTruthy(); // waiting is calm, and is not "needs a look"
    expect(screen.queryByTestId("needs-a-look")).toBeNull();
  });

  it("appears for a refused entry with the reason in our own words, marks its row, and Fix it opens its edit sheet", async () => {
    const e = await refusedEntry();
    await render(wrap(<Home />));
    const card = await screen.findByTestId("needs-a-look", {}, { timeout: 8000 });
    expect(within(card).getByText(copy.needLook(1))).toBeTruthy();
    expect(within(card).getByText(words.keptIntro)).toBeTruthy();
    expect(within(card).getByText(`· ${REASON}`, { exact: false })).toBeTruthy();
    expect(within(card).getByText(words.spentLine("₦30,000"))).toBeTruthy();
    noServerWords();
    expect(await screen.findByTestId("entry-refused")).toBeTruthy();
    expect(screen.queryByTestId("entry-pending")).toBeNull();
    fireEvent.press(screen.getByTestId(`needs-a-look-fix-${e.id}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/activity", params: { entry: e.id, fix: "1" } });
  });

  it("goes once the fixed entry is taken by the server; the entry is never dropped", async () => {
    const e = await refusedEntry();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    await render(wrap(<Home />, client));
    expect(await screen.findByTestId("needs-a-look", {}, { timeout: 8000 })).toBeTruthy();
    await editEntry(mockDiary.db!, e.id, { type: "INCOME" });
    await serverTakesIt();
    await act(async () => {
      await client.invalidateQueries({ queryKey: keys.diary });
    });
    await waitFor(() => expect(screen.queryByTestId("needs-a-look")).toBeNull());
    expect(await peek.entry(mockDiary.db!, e.id)).toMatchObject({ type: "INCOME", categoryId: "cat_gifts_received", synced: true, deleted: false });
  });
});

describe("Activity: fixing a refused entry", () => {
  it("opens on the edit sheet with the reason; switching to Received keeps the category and re-queues it; the server takes it", async () => {
    const e = await refusedEntry();
    mockParams = { entry: e.id, fix: "1" };
    await render(wrap(<Activity />));
    const sheet = await screen.findByTestId("edit-needs-look", {}, { timeout: 8000 });
    expect(within(sheet).getByText(REASON)).toBeTruthy();
    noServerWords();
    expect(screen.getByTestId("entry-refused")).toBeTruthy();

    fireEvent.press(screen.getByTestId("edit-type-received"));
    expect(await screen.findByTestId("edit-category-cat_gifts_received")).toBeTruthy();
    expect(screen.getByTestId("edit-category-cat_gifts_received").props.accessibilityState).toMatchObject({ selected: true });
    fireEvent.press(screen.getByTestId("edit-save"));
    await waitFor(async () => expect((await peek.outbox(mockDiary.db!)).map((o) => o.status)).toEqual(["pending"]));

    const queued = (await peek.outbox(mockDiary.db!))[0];
    expect(queued.payload).toMatchObject({ id: e.id, type: "INCOME", categoryId: "cat_gifts_received", amountKobo: 3_000_000, note: "From Opay" });
    await serverTakesIt();
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
    expect(await peek.entry(mockDiary.db!, e.id)).toMatchObject({ type: "INCOME", synced: true });
  });

  it("keeping it as Spent drops the income category, so the server can take it", async () => {
    const e = await refusedEntry();
    mockParams = { entry: e.id, fix: "1" };
    await render(wrap(<Activity />));
    expect(await screen.findByTestId("edit-needs-look", {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByTestId("edit-category-cat_gifts_received")).toBeNull(); // never offered on an expense
    fireEvent.press(screen.getByTestId("edit-save"));
    await waitFor(async () => expect((await peek.outbox(mockDiary.db!)).map((o) => o.status)).toEqual(["pending"]));
    expect((await peek.outbox(mockDiary.db!))[0].payload).toMatchObject({ type: "EXPENSE", categoryId: null });
  });

  it("the entry sheet says it needs a look and its action reads Fix it", async () => {
    const e = await refusedEntry();
    mockParams = { entry: e.id };
    await render(wrap(<Activity />));
    expect(await screen.findByTestId("detail-needs-look", {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByTestId("detail-sync")).toHaveTextContent(words.syncNeedsLook);
    expect(within(screen.getByTestId("detail-edit")).getByText(words.fixIt)).toBeTruthy();
  });
});

describe("Settings › On this phone", () => {
  it("lists what waits and what needs a look, with the reason in our own words and a way to fix it", async () => {
    const e = await refusedEntry();
    const bus = await createEntry(mockDiary.db!, { type: "EXPENSE", amountKobo: 30000, note: "bus" });
    await render(wrap(<OnThisPhone />));
    expect(await screen.findByText(settingsCopy("EN").phoneTitle)).toBeTruthy();
    expect(await screen.findByTestId("phone-refused", {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByTestId("phone-refused-line")).toHaveTextContent(copy.needLook(1));
    expect(screen.getByTestId("phone-waiting-line")).toHaveTextContent(copy.waitingToSend(1));
    expect(screen.getByTestId(`phone-reason-${e.id}`)).toHaveTextContent(REASON);
    expect(within(screen.getByTestId("phone-waiting")).getByTestId(`phone-item-${bus.id}`)).toBeTruthy();
    noServerWords();
    for (const text of [REASON, words.keptIntro, words.refusedTitle, words.waitingTitle]) {
      expect(text).not.toMatch(JARGON);
      expect(text).not.toMatch(BLAME);
    }
    fireEvent.press(screen.getByTestId(`phone-fix-${e.id}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/activity", params: { entry: e.id, fix: "1" } });
  });

  it("nothing on the phone: everything is saved, no lists", async () => {
    await render(wrap(<OnThisPhone />));
    expect(await screen.findByText(copy.allSaved)).toBeTruthy();
    expect(screen.queryByTestId("phone-refused")).toBeNull();
    expect(screen.queryByTestId("phone-waiting")).toBeNull();
    expect(screen.queryByTestId("phone-send-now")).toBeNull();
  });
});
