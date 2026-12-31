// "Add to your business" (B1-AddSale, -AddCost, -AddCapital, -AddDraw, B1-BusinessSaved): every entry is in SQLite with a client UUID
// and BOTH business fields before any network call, then one send is asked for; nothing typed is lost; change and delete with Undo.
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { __clearAllDrafts } from "@/components/ui/sheet";
import { businessScreenCopyEnglish as S } from "@/lib/messages-native/business-screens-copy";
import { homeCopyEnglish } from "@/lib/messages/copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { createEntry } from "@/lib/offline-sync/outbox";
import { saveBusiness } from "@/lib/offline-sync/saved-business";
import { openTestDiary, peek } from "@/test/diary";

import { fakeApi, goodDay, ME, settleScreens, wrap } from "./home-harness";

const mockApi = fakeApi();
const mockDiary: { db: PennyPlanDb | null } = { db: null };
jest.mock("@/lib/offline-sync/runtime", () => ({
  getDb: async () => mockDiary.db,
  subscribeNetwork: (cb: (v: boolean) => void) => {
    cb(true);
    return () => undefined;
  },
  sendNow: jest.fn(async () => ({ state: "offline", pending: 0 })),
  startOfflineSync: jest.fn(() => () => undefined),
}));
// What the phone held, and what had gone over the network, at the moment a send was asked for.
const mockSyncSeen: { entries: number; outbox: number; calls: string[] }[] = [];
const mockRequestSync = jest.fn();
jest.mock("@/lib/auth/phone", () => ({
  ...jest.requireActual("@/lib/auth/phone"),
  requestSync: (...a: unknown[]) => mockRequestSync(...a),
}));
const mockBack = jest.fn();
const mockParams: { value: Record<string, string> } = { value: {} };
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: (...a: unknown[]) => mockBack(...a), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams.value,
  useFocusEffect: jest.fn(),
  usePathname: () => "/business/add",
}));

// eslint-disable-next-line import/first
import AddRoute from "@/app/(app)/business/add";

const BUSINESS = { name: "Ike's Kitchen", startedOn: "2026-11-01", openingCashKobo: null, paused: false, createdAt: "2026-11-01T08:00:00.000Z" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
  mockApi.setOffline(false);
  mockDiary.db = await openTestDiary();
  mockBack.mockClear();
  mockParams.value = {};
  mockSyncSeen.length = 0;
  mockRequestSync.mockReset();
  mockRequestSync.mockImplementation(async () => {
    mockSyncSeen.push({ entries: await peek.entryCount(mockDiary.db!), outbox: await peek.outboxCount(mockDiary.db!), calls: mockApi.calls.map((c) => c.route) });
  });
  __clearAllDrafts();
  goodDay(mockApi);
  mockApi.routes["GET /v1/me"] = () => ({ status: 200, body: { ...ME, useFor: "BOTH" } });
  mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: BUSINESS });
});
afterEach(async () => {
  await settleScreens();
  await mockDiary.db?.close().catch(() => undefined);
});

const press = async (id: string) => fireEvent.press(await screen.findByTestId(id));
const onlyEntry = async () => {
  const outbox = await peek.outbox(mockDiary.db!);
  expect(outbox).toHaveLength(1);
  return { item: outbox[0], entry: (await peek.entry(mockDiary.db!, outbox[0].entryId))! };
};

describe("adding to the business", () => {
  it("a sale: in SQLite with a client UUID and both business fields BEFORE any network call, then one send asked for", async () => {
    await render(wrap(<AddRoute />));
    await fireEvent.changeText(await screen.findByTestId("biz-amount"), "15000");
    await press("biz-new-item");
    await fireEvent.changeText(await screen.findByTestId("biz-new-item-text"), "jollof");
    await press("biz-new-item-add");
    await press("biz-log");
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledTimes(1));
    const { item, entry } = await onlyEntry();
    expect(entry.id).toMatch(UUID);
    expect(entry).toMatchObject({ type: "INCOME", amountKobo: 1_500_000, businessKind: "SALE", businessCategory: null, note: "jollof", synced: false });
    expect(item.payload).toMatchObject({ id: entry.id, businessKind: "SALE", businessCategory: null });
    // when the send was asked for, the entry was already on the phone and nothing had gone to the sync endpoint
    expect(mockSyncSeen[0]).toMatchObject({ entries: 1, outbox: 1 });
    expect(mockSyncSeen[0].calls.filter((r) => r.includes("/v1/sync") || r.includes("/v1/entries"))).toEqual([]);
    expect(mockApi.calls.map((c) => c.route).filter((r) => r.startsWith("POST"))).toEqual([]); // the screen never sends anything itself
    expect(await screen.findByText(S.saved("Sale", "₦15,000"))).toBeTruthy();
    expect(screen.getByTestId("toast-tick", { includeHiddenElements: true })).toBeTruthy();
    expect(mockBack).toHaveBeenCalled();
  });

  it("with no signal it saves just the same (the outbox sends later)", async () => {
    mockApi.setOffline(true);
    await render(wrap(<AddRoute />));
    await fireEvent.changeText(await screen.findByTestId("biz-amount"), "2000");
    await press("biz-log");
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledTimes(1));
    expect((await onlyEntry()).entry.businessKind).toBe("SALE");
  });

  it("a cost asks what it was for, and keeps everything typed while it asks", async () => {
    await render(wrap(<AddRoute />));
    await press("biz-kind-COST");
    await fireEvent.changeText(await screen.findByTestId("biz-amount"), "6000");
    expect(screen.getByText(S.saveCost)).toBeTruthy();
    await press("biz-log");
    expect((await screen.findByTestId("biz-cat-problem")).props.children).toBe(S.costPick);
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
    expect(screen.getByTestId("biz-amount").props.value).toBe("6000");
    await press("biz-cat-STOCK");
    expect(screen.getByTestId("biz-cogs")).toBeTruthy();
    await press("biz-cat-RENT");
    expect(screen.getByTestId("biz-running")).toBeTruthy();
    await press("biz-cat-STOCK");
    await press("biz-log");
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledTimes(1));
    expect((await onlyEntry()).entry).toMatchObject({ type: "EXPENSE", businessKind: "COST", businessCategory: "STOCK" });
  });

  it("shows all eighteen cost tiles in the owner's order, each named; spoilage is cost of goods, delivery a running cost", async () => {
    await render(wrap(<AddRoute />));
    await press("biz-kind-COST");
    const tiles = await screen.findAllByTestId(/^biz-cat-[A-Z_]+$/);
    expect(tiles.map((t) => String(t.props.testID).replace("biz-cat-", ""))).toEqual([
      "STOCK", "PACKAGING", "TRANSPORT", "DELIVERY", "UTILITIES", "ELECTRICITY", "DATA_AIRTIME", "RENT", "STAFF",
      "REPAIRS", "EQUIPMENT", "SUPPLIES", "MARKETING", "WATER", "LEVIES", "FEES", "SPOILAGE", "OTHER",
    ]);
    expect(tiles.map((t) => t.props.accessibilityLabel)).toEqual(tiles.map((t) => S.costNames[String(t.props.testID).replace("biz-cat-", "") as keyof typeof S.costNames]));
    expect(screen.getByText("Delivery & dispatch")).toBeTruthy();
    await press("biz-cat-SPOILAGE");
    expect(screen.getByTestId("biz-cogs")).toBeTruthy();
    expect(screen.getByText(S.cogsBody, { exact: false })).toBeTruthy();
    await press("biz-cat-DELIVERY");
    expect(screen.getByTestId("biz-running")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("biz-amount"), "1500");
    await press("biz-log");
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledTimes(1));
    const { item, entry } = await onlyEntry();
    expect(entry).toMatchObject({ type: "EXPENSE", businessKind: "COST", businessCategory: "DELIVERY", amountKobo: 150_000 });
    expect(item.payload).toMatchObject({ businessKind: "COST", businessCategory: "DELIVERY" });
  });

  it("typed words pick a new category: 'nepa bill 15000' is Light & power", async () => {
    await render(wrap(<AddRoute />));
    await fireEvent.changeText(await screen.findByTestId("biz-words"), "nepa bill 15000");
    expect(screen.getByTestId("biz-cat-ELECTRICITY").props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByTestId("biz-amount").props.value).toBe("15,000");
  });

  it("money taken out shows its personal twin before saving, and is saved as such", async () => {
    await render(wrap(<AddRoute />));
    await press("biz-kind-OWNER_DRAW");
    await fireEvent.changeText(await screen.findByTestId("biz-amount"), "5000");
    expect(screen.getByTestId("biz-twin")).toBeTruthy();
    expect(screen.getByText(S.drawTwinTitle)).toBeTruthy();
    expect(screen.getByTestId("biz-draw-note")).toBeTruthy();
    await press("biz-why-Rent");
    await press("biz-log");
    expect(await screen.findByText(S.saved(S.kindTookOutShort, "₦5,000"))).toBeTruthy();
    expect((await onlyEntry()).entry).toMatchObject({ type: "EXPENSE", businessKind: "OWNER_DRAW", businessCategory: null, note: "Rent" });
  });

  it("money put in: where it came from, and what is left to earn back after it", async () => {
    await render(wrap(<AddRoute />));
    await press("biz-kind-CAPITAL_IN");
    expect(screen.getByText(S.putInAmountLabel)).toBeTruthy();
    await fireEvent.changeText(await screen.findByTestId("biz-amount"), "50000");
    await press("biz-source-My savings");
    await waitFor(() => expect(screen.getByText(S.putInBody("₦50,000"), { exact: false })).toBeTruthy());
    await press("biz-log");
    expect((await onlyEntry()).entry).toMatchObject({ type: "INCOME", businessKind: "CAPITAL_IN", note: "My savings" });
  });

  it("is worded the artboards' way: Put in · Took out, the day row, one Save button and the privacy line", async () => {
    await render(wrap(<AddRoute />));
    expect(await screen.findByText(S.tabPutIn)).toBeTruthy();
    expect(screen.getByText(S.tabTookOut)).toBeTruthy();
    expect(screen.getByTestId("biz-when-words").props.children).toMatch(/^Today, /);
    expect(screen.getByText(S.saveSale)).toBeTruthy();
    expect(screen.getByText(S.onlyYou)).toBeTruthy();
    expect(screen.getByTestId("biz-mic")).toBeTruthy();
    expect(screen.queryByText("Log it and add another")).toBeNull();
  });

  it("typed words fill the card as you type, on the phone; nothing is saved until Save", async () => {
    await render(wrap(<AddRoute />));
    await fireEvent.changeText(await screen.findByTestId("biz-words"), "sold 5 jollof packs 12500");
    expect(screen.getByTestId("biz-amount").props.value).toBe("12,500");
    expect(screen.getByTestId("biz-filled")).toBeTruthy();
    expect(screen.getByTestId("biz-item-5 jollof packs").props.accessibilityState).toEqual({ selected: true });
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
    // words naming a cost move a sale to Cost, with the tile picked
    await fireEvent.changeText(screen.getByTestId("biz-words"), "rice and oil 20000");
    expect(screen.getByTestId("biz-cat-STOCK").props.accessibilityState).toEqual({ checked: true });
    await press("biz-log");
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledTimes(1));
    expect((await onlyEntry()).entry).toMatchObject({ businessKind: "COST", businessCategory: "STOCK", amountKobo: 2_000_000, note: "rice and oil" });
  });

  it("closing keeps the draft for next time", async () => {
    const first = await render(wrap(<AddRoute />));
    await fireEvent.changeText(await screen.findByTestId("biz-amount"), "777");
    await first.unmount();
    await render(wrap(<AddRoute />));
    expect((await screen.findByTestId("biz-amount")).props.value).toBe("777");
  });

  it("Undo takes a new entry away again", async () => {
    await render(wrap(<AddRoute />));
    await fireEvent.changeText(await screen.findByTestId("biz-amount"), "1000");
    await press("biz-log");
    await fireEvent.press(await screen.findByText(homeCopyEnglish.undo));
    await waitFor(async () => expect((await peek.entry(mockDiary.db!, (await peek.outbox(mockDiary.db!))[0].entryId))?.deleted).toBe(true));
  });

  it("someone with no business has nothing to add to: the sheet closes, nothing saved", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 404, body: { code: "NOT_FOUND", details: { reason: "NOT_TURNED_ON" } } });
    await render(wrap(<AddRoute />));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
  });
});

describe("What was sold: own items first, then suggestions for what the business sells (owner, 29 Dec 2026)", () => {
  const chipLabels = () => screen.getAllByTestId(/^biz-item-/).map((c) => String(c.props.testID).replace("biz-item-", ""));
  const sale = (note: string, minutesAgo: number) =>
    createEntry(mockDiary.db!, { type: "INCOME", amountKobo: 100_000, occurredAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(), note, businessKind: "SALE" });

  it("recent items lead, then the Food suggestions, never twice (case ignored); + New item stays", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: { ...BUSINESS, sells: "FOOD" } });
    await sale("Egusi soup", 5);
    await sale("jollof rice", 1);
    await render(wrap(<AddRoute />));
    // the diary and the business answer arrive separately; once both are in, this is the order
    await waitFor(() => expect(chipLabels()).toEqual(["jollof rice", "Egusi soup", "Fried rice", "Small chops", "Shawarma", "Meat pie", "Puff-puff", "Drinks", "Takeaway packs"]), { timeout: 5000 });
    expect(screen.getByTestId("biz-new-item")).toBeTruthy();
    await press("biz-item-Shawarma");
    expect(screen.getByTestId("biz-item-Shawarma").props.accessibilityState).toEqual({ selected: true });
    expect(chipLabels()[4]).toBe("Shawarma"); // picking a suggestion never moves it
  });

  it("a business that has not said (or sells Other) gets only its own items", async () => {
    mockApi.routes["GET /v1/business"] = () => ({ status: 200, body: { ...BUSINESS, sells: "OTHER" } });
    await sale("Egusi soup", 5);
    await render(wrap(<AddRoute />));
    await waitFor(() => expect(chipLabels()).toEqual(["Egusi soup"]), { timeout: 5000 });
    expect(screen.getByTestId("biz-new-item")).toBeTruthy();
  });

  it("with no signal the suggestions come from what the phone remembers", async () => {
    await saveBusiness(mockDiary.db!, "user-ada", { name: BUSINESS.name, startedOn: BUSINESS.startedOn, openingCashKobo: null, paused: false, sells: "PHONES_GADGETS" });
    mockApi.setOffline(true);
    await render(wrap(<AddRoute />));
    await waitFor(() => expect(chipLabels()).toContain("Charger"), { timeout: 5000 });
    expect(chipLabels()[0]).toBe("Phone");
  });
});

describe("the amount's problem (owner's dark screenshots, 29 Dec 2026)", () => {
  it("is the error border and the words under it, on the field's own background (no red fill)", async () => {
    await render(wrap(<AddRoute />));
    await press("biz-log");
    expect(await screen.findByTestId("biz-amount-problem")).toBeTruthy();
    const box = String(screen.getByTestId("biz-amount-box").props.className ?? "");
    expect(box).toContain("border-pp-error");
    expect(box).toContain("bg-pp-surface");
    expect(box).not.toContain("error-container");
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
  });
});

describe("changing a business entry", () => {
  it("opens filled in and saves the change through the outbox", async () => {
    const saved = await createEntry(mockDiary.db!, { type: "INCOME", amountKobo: 1_500_000, occurredAt: new Date().toISOString(), note: "jollof", businessKind: "SALE", businessCategory: null });
    await peek.clearOutbox(mockDiary.db!);
    mockParams.value = { entry: saved.id };
    await render(wrap(<AddRoute />));
    expect((await screen.findByTestId("biz-amount")).props.value).toBe("15000");
    await fireEvent.changeText(screen.getByTestId("biz-amount"), "16000");
    await press("biz-save-change");
    await waitFor(async () => expect((await peek.entry(mockDiary.db!, saved.id))?.amountKobo).toBe(1_600_000));
    expect((await peek.entry(mockDiary.db!, saved.id))?.businessKind).toBe("SALE");
  });

  it("delete takes it away at once, and Undo brings it back (no 'Are you sure?')", async () => {
    const saved = await createEntry(mockDiary.db!, { type: "INCOME", amountKobo: 1_500_000, occurredAt: new Date().toISOString(), note: "jollof", businessKind: "SALE", businessCategory: null });
    mockParams.value = { entry: saved.id };
    await render(wrap(<AddRoute />));
    await press("biz-delete");
    await waitFor(async () => expect((await peek.entry(mockDiary.db!, saved.id))?.deleted).toBe(true));
    await fireEvent.press(await screen.findByText(homeCopyEnglish.undo));
    await waitFor(async () => expect((await peek.entry(mockDiary.db!, saved.id))?.deleted).toBe(false));
  });

  it("an entry deleted elsewhere says so kindly", async () => {
    mockParams.value = { entry: "11111111-1111-4111-8111-111111111111" };
    await render(wrap(<AddRoute />));
    expect(await screen.findByTestId("biz-entry-gone")).toBeTruthy();
  });
});
