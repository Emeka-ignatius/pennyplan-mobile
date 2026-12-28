// Quick add (P2-AddType, P2-Income, P2-AddPaste, P2-Confirm): every save goes through the outbox and is in SQLite,
// and the screen sends nothing itself; offline saves at once; unsure readings show the Confirm Card; nothing typed is ever lost.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { __resetSavedStore } from "@/components/home/saved-store";
import { __clearAllDrafts } from "@/components/ui/sheet";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { addCopyEnglish } from "@/lib/messages-native/add-copy";
import { homeNativeCopyEnglish } from "@/lib/messages-native/home-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { openTestDiary, peek } from "@/test/diary";

import { capture, CATEGORIES, fakeApi, goodDay, settleScreens, wrap } from "./home-harness";

const GIFTS = { id: "cat_gifts_received", name: "Gifts received", kind: "INCOME", parentId: null, icon: null, isDefault: true, sortOrder: 5 };

const mockApi = fakeApi();
const mockDiary: { db: PennyPlanDb | null } = { db: null };
const mockSendNow = jest.fn();
jest.mock("@/lib/offline-sync/runtime", () => ({
  getDb: async () => mockDiary.db,
  subscribeNetwork: (cb: (v: boolean) => void) => {
    cb(true);
    return () => undefined;
  },
  sendNow: (...a: unknown[]) => mockSendNow(...a),
  startOfflineSync: jest.fn(() => () => undefined),
}));
const mockBack = jest.fn();
const mockParams: { value: Record<string, string> } = { value: {} };
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: (...a: unknown[]) => mockBack(...a), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams.value,
  useFocusEffect: jest.fn(),
}));

// eslint-disable-next-line import/first
import Add from "@/app/(app)/add/index";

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
  mockSendNow.mockReset();
  __clearAllDrafts();
  __resetSavedStore();
  goodDay(mockApi);
});
afterEach(async () => {
  await settleScreens();
  await mockDiary.db?.close().catch(() => undefined);
});

const press = async (testID: string) => fireEvent.press(await screen.findByTestId(testID));
const keys = async (...ks: string[]) => {
  for (const k of ks) await press(`key-${k}`);
};
const onlyEntry = async () => {
  const outbox = await peek.outbox(mockDiary.db!);
  expect(outbox).toHaveLength(1);
  return (await peek.entry(mockDiary.db!, outbox[0].entryId))!;
};

describe("quick add: Type", () => {
  it("a confident reading saves at once through the outbox, closes the sheet and says so", async () => {
    mockApi.routes["POST /v1/capture/text"] = () => ({ status: 201, body: capture() });
    await render(wrap(<Add />));
    expect(await screen.findByText(homeCopyEnglish.addTitle)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("add-text"), "rice");
    await keys("4", "5", "0", "0");
    expect(screen.getByTestId("add-text").props.value).toBe("rice 4500");
    expect(screen.getByTestId("read-amount")).toBeTruthy();

    await press("add-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    const entry = await onlyEntry();
    expect(entry).toMatchObject({ type: "EXPENSE", amountKobo: 450000, categoryId: "cat_food", note: "rice", synced: false });
    expect(mockApi.called("POST /v1/capture/text")[0].body).toEqual({ text: "rice 4500" });
    expect(mockSendNow).not.toHaveBeenCalled(); // the screen never sends; the sync triggers do
    expect(await screen.findByText(homeNativeCopyEnglish.savedOnPhoneToast("Rice", "₦4,500"))).toBeTruthy();
  });

  it("offline: saved on the phone at once with what the phone can read, before any send", async () => {
    mockApi.setOffline(true);
    await render(wrap(<Add />));
    await fireEvent.changeText(await screen.findByTestId("add-text"), "bus 300");
    await press("add-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    const entry = await onlyEntry();
    expect(entry).toMatchObject({ amountKobo: 30000, note: "bus", synced: false });
    expect(entry.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(mockSendNow).not.toHaveBeenCalled(); // the screen never sends; the sync triggers do
    expect(await screen.findByText(homeNativeCopyEnglish.savedOnPhoneToast("Bus", "₦300"))).toBeTruthy();
  });

  it("the person's own category and channel win over the reading", async () => {
    mockApi.routes["POST /v1/capture/text"] = () => ({ status: 201, body: capture() });
    await render(wrap(<Add />));
    await fireEvent.changeText(await screen.findByTestId("add-text"), "rice 4500");
    await press("add-cat-cat_transport");
    await press("read-channel");
    await press("add-channel-acc-cash");
    await press("add-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await onlyEntry()).toMatchObject({ categoryId: "cat_transport", accountId: "acc-cash" });
  });

  it("no amount: says how, saves nothing, keeps the words", async () => {
    await render(wrap(<Add />));
    await fireEvent.changeText(await screen.findByTestId("add-text"), "rice");
    await press("add-save");
    expect(await screen.findByText(homeCopyEnglish.noAmount)).toBeTruthy();
    expect(screen.getByTestId("add-text").props.value).toBe("rice");
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
    expect(mockApi.called("POST /v1/capture/text")).toHaveLength(0);
  });

  it("loading: the button says it is reading and can't be pressed twice", async () => {
    mockApi.routes["POST /v1/capture/text"] = () => "hang";
    await render(wrap(<Add />));
    await fireEvent.changeText(await screen.findByTestId("add-text"), "rice 4500");
    await press("add-save");
    expect(await screen.findByText(homeCopyEnglish.quickBusy)).toBeTruthy();
    await press("add-save");
    expect(mockApi.called("POST /v1/capture/text")).toHaveLength(1);
  });

  it("closed while the words are being read: nothing is saved behind the person's back, and the words wait in the draft", async () => {
    let answer: (v: { status: number; body: unknown }) => void = () => undefined;
    mockApi.routes["POST /v1/capture/text"] = () => new Promise((resolve) => (answer = resolve));
    const first = await render(wrap(<Add />));
    await fireEvent.changeText(await screen.findByTestId("add-text"), "rice 4500");
    await press("add-save");
    expect(await screen.findByText(homeCopyEnglish.quickBusy)).toBeTruthy();
    await first.unmount(); // Back while it reads
    answer({ status: 201, body: capture() }); // a confident reading arrives after the sheet has gone
    await new Promise((r) => setTimeout(r, 50));
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
    expect(screen.queryByText(homeNativeCopyEnglish.savedOnPhoneToast("Rice", "₦4,500"))).toBeNull();
    await render(wrap(<Add />));
    expect((await screen.findByTestId("add-text")).props.value).toBe("rice 4500");
  });

  it("closing keeps the draft: the words are there next time (SPEC 13.1 item 9)", async () => {
    const first = await render(wrap(<Add />));
    await fireEvent.changeText(await screen.findByTestId("add-text"), "rice 45");
    await press("sheet-close");
    expect(mockBack).toHaveBeenCalled();
    await first.unmount();
    await render(wrap(<Add />));
    expect((await screen.findByTestId("add-text")).props.value).toBe("rice 45");
  });
});

describe("quick add: the Confirm Card", () => {
  it("an unsure reading shows the card; the last channel is marked 'Check this'; Save keeps the card's choices", async () => {
    await peek.putMeta(mockDiary.db!, "lastAccount", JSON.stringify("acc-opay"));
    mockApi.routes["POST /v1/capture/text"] = () => ({ status: 201, body: capture({ level: "medium", note: "for market", reasons: ["Is this today?"] }) });
    await render(wrap(<Add />));
    await fireEvent.changeText(await screen.findByTestId("add-text"), "I buy rice 4500 for market");
    await press("add-save");

    const card = await screen.findByTestId("confirm-card");
    expect(screen.getByText(homeCopyEnglish.checkTitle)).toBeTruthy();
    expect(within(card).getByText(addCopyEnglish.weRead("I buy rice 4500 for market"))).toBeTruthy();
    expect(within(card).getByTestId("confirm-amount").props.children).toBe("₦4,500");
    expect(within(card).getByText("Is this today?", { exact: false })).toBeTruthy();
    expect(await within(card).findByTestId("confirm-row-channel-check")).toBeTruthy();
    expect(within(card).getByText(addCopyEnglish.usedLast)).toBeTruthy();
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0); // nothing saved until Save

    await press("confirm-row-when");
    await press("confirm-when-yesterday");
    await press("confirm-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    const entry = await onlyEntry();
    expect(entry).toMatchObject({ amountKobo: 450000, categoryId: "cat_food", accountId: "acc-opay", note: "for market" });
    expect(new Date(entry.occurredAt).getDate()).toBe(new Date(Date.now() - 86_400_000).getDate());
  });

  it("Undo puts the reading away and keeps the words; Edit goes back to Type with the amount", async () => {
    mockApi.routes["POST /v1/capture/text"] = () => ({ status: 201, body: capture({ level: "low" }) });
    await render(wrap(<Add />));
    await fireEvent.changeText(await screen.findByTestId("add-text"), "rice 4500");
    await press("add-save");
    await press("confirm-undo");
    expect((await screen.findByTestId("add-text")).props.value).toBe("rice 4500");

    await press("add-save");
    await press("confirm-edit");
    expect((await screen.findByTestId("add-text")).props.value).toBe("rice 4500");
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
  });
});

describe("quick add: Paste alert", () => {
  const ALERT = "GTBank Debit Alert Amt: NGN4,500.00 Desc: NIP TRF TO MAMA NKECHI";

  it("always shows the card, saved as a bank alert; says what is kept", async () => {
    mockApi.routes["POST /v1/capture/text"] = () => ({ status: 201, body: capture({ note: "Mama Nkechi", counterparty: "Mama Nkechi", accountId: "acc-opay" }, { channel: "ALERT" }) });
    await render(wrap(<Add />));
    await press("add-how-paste");
    expect(screen.getByText(addCopyEnglish.pasteKeeps)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("add-paste-text"), ALERT);
    await press("add-read");
    expect(await screen.findByTestId("confirm-card")).toBeTruthy();
    await press("confirm-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await onlyEntry()).toMatchObject({ amountKobo: 450000, source: "ALERT", counterparty: "Mama Nkechi" });
  });

  it("offline: the card says it couldn't be read for you, with the amount found; still saved on the phone", async () => {
    mockApi.setOffline(true);
    await render(wrap(<Add />));
    await press("add-how-paste");
    await fireEvent.changeText(screen.getByTestId("add-paste-text"), "Amt 4,500 to Mama");
    await press("add-read");
    expect(await screen.findByTestId("confirm-offline")).toBeTruthy();
    expect(screen.getByText(homeCopyEnglish.offlineDraft)).toBeTruthy();
    await press("confirm-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await onlyEntry()).toMatchObject({ amountKobo: 450000, synced: false });
  });

  // The owner's phone, 16 Dec: a credit alert ("From Opay") was read as money in with "Gifts received", but the sheet's
  // untouched "Spent" won the type, so an expense with an income category was saved and the server refused it.
  it("money in from an alert is saved as money in with its category, even though the sheet started on Spent", async () => {
    mockApi.routes["GET /v1/categories"] = () => ({ status: 200, body: [...CATEGORIES, GIFTS] });
    mockApi.routes["POST /v1/capture/text"] = () => ({
      status: 201,
      body: capture(
        { type: "INCOME", amountKobo: 3_000_000, category: { id: "cat_gifts_received", key: "gifts_received", name: "Gifts received", matched: null }, note: "From Opay", counterparty: "Opay", confidence: 0.72, level: "medium", reasons: ["Money in from a person could be a gift, sales or pay. Please check the category."] },
        { channel: "ALERT" },
      ),
    });
    await render(wrap(<Add />));
    await press("add-how-paste");
    await fireEvent.changeText(screen.getByTestId("add-paste-text"), "Credit Amt NGN30,000.00 From Opay");
    await press("add-read");
    expect(await screen.findByTestId("confirm-card")).toBeTruthy();
    expect(screen.getByTestId("confirm-amount").props.children).toBe("+₦30,000");
    await press("confirm-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await onlyEntry()).toMatchObject({ type: "INCOME", amountKobo: 3_000_000, categoryId: "cat_gifts_received", source: "ALERT" });
  });

  it("the person chose Spent on purpose: an income category from the reading is dropped, never saved with an expense", async () => {
    mockApi.routes["GET /v1/categories"] = () => ({ status: 200, body: [...CATEGORIES, GIFTS] });
    mockApi.routes["POST /v1/capture/text"] = () => ({
      status: 201,
      body: capture({ type: "INCOME", amountKobo: 3_000_000, category: { id: "cat_gifts_received", key: "gifts_received", name: "Gifts received", matched: null }, note: "From Opay" }, { channel: "ALERT" }),
    });
    await render(wrap(<Add />));
    expect(await screen.findByTestId("add-cat-cat_food")).toBeTruthy(); // the categories have arrived
    await press("add-type-received");
    await press("add-type-spent");
    await press("add-how-paste");
    await fireEvent.changeText(screen.getByTestId("add-paste-text"), "Credit Amt NGN30,000.00 From Opay");
    await press("add-read");
    expect(await screen.findByTestId("confirm-card")).toBeTruthy();
    await press("confirm-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await onlyEntry()).toMatchObject({ type: "EXPENSE", categoryId: null });
  });

  it("a message with no amount: the card asks for it and Save waits", async () => {
    mockApi.routes["POST /v1/capture/text"] = () => ({ status: 201, body: capture({ canSave: false, amountKobo: null }) });
    await render(wrap(<Add />));
    await press("add-how-paste");
    await fireEvent.changeText(screen.getByTestId("add-paste-text"), "hello");
    await press("add-read");
    expect(await screen.findByText(addCopyEnglish.addAmount)).toBeTruthy();
    expect(screen.getByTestId("confirm-save").props.accessibilityState.disabled).toBe(true);
  });
});

describe("quick add: Received (P2-Income)", () => {
  it("opens on Received from a link and saves money in", async () => {
    mockParams.value = { type: "income" };
    mockApi.routes["POST /v1/capture/text"] = () => ({ status: 201, body: capture({ type: "INCOME", amountKobo: 8_500_000, category: { id: "cat_salary_wages", key: "salary_wages", name: "Salary / wages", matched: "salary" }, note: "salary" }) });
    await render(wrap(<Add />));
    expect(await screen.findByText(addCopyEnglish.titleIncome)).toBeTruthy();
    expect(await screen.findByTestId("add-cat-cat_salary_wages")).toBeTruthy();
    expect(screen.queryByTestId("add-cat-cat_food")).toBeNull();
    await fireEvent.changeText(screen.getByTestId("add-text"), "salary 85000");
    await press("add-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await onlyEntry()).toMatchObject({ type: "INCOME", amountKobo: 8_500_000, categoryId: "cat_salary_wages" });
  });
});
