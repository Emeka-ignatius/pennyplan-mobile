// Quick add's save path (lib/offline-sync/CLAUDE.md): the entry and its outbox row are in SQLite, with the client UUID,
// and the screen itself makes NO network call (the sync triggers send it). The toasts follow what really happened; Undo
// queues a deletion. Real SQLite, fake API.
import { QueryClient } from "@tanstack/react-query";

import { __resetSavedStore, savedHere } from "@/components/home/saved-store";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { homeNativeCopyEnglish } from "@/lib/messages-native/home-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { syncOutbox } from "@/lib/offline-sync/sync";
import { FakeServer } from "@/test/fake-server";
import { openTestDiary, peek } from "@/test/diary";

const mockSendNow = jest.fn();
jest.mock("@/lib/offline-sync/runtime", () => ({ sendNow: (...a: unknown[]) => mockSendNow(...a), getDb: jest.fn() }));
const mockConfirm = jest.fn(async () => ({ status: "CONFIRMED", edited: false }));
jest.mock("@/lib/queries/capture", () => ({ confirmCapture: (...a: unknown[]) => mockConfirm(...(a as [])) }));
jest.mock("@/lib/queries/add-lists", () => ({ rememberAccount: jest.fn(async () => undefined) }));
// After every write the screen asks for a send (lib/auth/phone.ts); it never sends itself.
const mockRequestSync = jest.fn(async () => undefined);
jest.mock("@/lib/auth/phone", () => ({ requestSync: () => mockRequestSync() }));

// eslint-disable-next-line import/first
import { blankDraft, type AddDraft } from "./add-logic";
// eslint-disable-next-line import/first
import { announceSaved, noticeSent, saveDraft } from "./save-entry";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rice: AddDraft & { amountKobo: number } = { ...blankDraft(), amountKobo: 450000, note: "rice", categoryId: "cat_food", captureId: "cap-1" };

let db: PennyPlanDb;
let server: FakeServer;
let queryClient: QueryClient;
const toast = { show: jest.fn() };
const messages = () => toast.show.mock.calls.map((c) => (c[0] as { message: string }).message);
const realFetch = globalThis.fetch;
const fetchSpy = jest.fn();

beforeEach(async () => {
  db = await openTestDiary();
  server = new FakeServer();
  queryClient = new QueryClient();
  mockSendNow.mockReset();
  mockRequestSync.mockClear();
  mockConfirm.mockClear();
  toast.show.mockClear();
  fetchSpy.mockReset();
  globalThis.fetch = fetchSpy as unknown as typeof fetch;
  __resetSavedStore();
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const ctx = () => ({ db, toast, queryClient, lang: "EN" as const });

describe("saving from quick add", () => {
  it("is in SQLite, entry and outbox row, with a client UUID; the screen makes no network call", async () => {
    const entry = await saveDraft(db, rice);
    await announceSaved({ ...ctx(), entry, name: "Rice", captureId: "cap-1" });
    expect(entry.id).toMatch(UUID);
    expect(await peek.entry(db, entry.id)).toMatchObject({ id: entry.id, amountKobo: 450000, note: "rice", categoryId: "cat_food", synced: false, source: "MANUAL" });
    const queued = await peek.outbox(db);
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ entryId: entry.id, status: "pending", payload: expect.objectContaining({ id: entry.id, amountKobo: 450000 }) });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockSendNow).not.toHaveBeenCalled();
    expect(mockRequestSync).toHaveBeenCalledTimes(1); // asks the sync for a send, once, after the entry is in SQLite
  });

  it("says 'saved on your phone' with Undo, and nothing is confirmed before the server has it", async () => {
    const entry = await saveDraft(db, rice);
    await announceSaved({ ...ctx(), entry, name: "Rice", captureId: "cap-1" });
    expect(messages()).toEqual([homeNativeCopyEnglish.savedOnPhoneToast("Rice", "₦4,500")]);
    expect(toast.show.mock.calls[0][0].action.label).toBe(homeCopyEnglish.undo);
    await noticeSent(ctx()); // a sync that could not send: nothing changes
    expect(messages()).toHaveLength(1);
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(savedHere().get(entry.id)).toMatchObject({ amountKobo: 450000, syncedAt: null });
  });

  it("once the sync sent it: 'saved', the numbers refresh, and the reading is confirmed (once)", async () => {
    const refresh = jest.spyOn(queryClient, "invalidateQueries");
    const entry = await saveDraft(db, rice);
    await announceSaved({ ...ctx(), entry, name: "Rice", captureId: "cap-1" });
    await syncOutbox(db, server.sendEntries); // what the sync triggers do
    await noticeSent(ctx());
    await noticeSent(ctx());
    expect(messages()).toEqual([homeNativeCopyEnglish.savedOnPhoneToast("Rice", "₦4,500"), homeNativeCopyEnglish.savedToast("Rice", "₦4,500")]);
    expect(server.entries.get(entry.id)).toMatchObject({ amountKobo: 450000 });
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(mockConfirm).toHaveBeenCalledWith("cap-1", entry.id);
    expect(refresh).toHaveBeenCalledWith({ queryKey: ["derived"] });
    expect(savedHere().get(entry.id)?.syncedAt).not.toBeNull();
  });

  it("Undo marks it deleted and queues the deletion; 'saved' never shows after it", async () => {
    const entry = await saveDraft(db, rice);
    await announceSaved({ ...ctx(), entry, name: "Rice", captureId: null });
    await toast.show.mock.calls[0][0].action.onPress();
    await new Promise((r) => setTimeout(r, 10));
    expect((await peek.entry(db, entry.id))?.deleted).toBe(true);
    expect((await peek.outbox(db)).at(-1)?.payload).toMatchObject({ id: entry.id, deleted: true });
    expect(mockRequestSync).toHaveBeenCalledTimes(2); // the save, then the Undo
    await syncOutbox(db, server.sendEntries);
    await noticeSent(ctx());
    expect(messages()).toContain(homeCopyEnglish.entryRemoved);
    expect(messages()).not.toContain(homeNativeCopyEnglish.savedToast("Rice", "₦4,500"));
    expect(savedHere().has(entry.id)).toBe(false);
  });
});
