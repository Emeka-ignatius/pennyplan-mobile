// Quick add: Speak (P2-AddSpeak), Receipt (P2-AddReceipt) and the one-tap Paste. Permissions only from a tap (asked once,
// "turned off" explains and opens the phone's settings); a recording or photo is read, lands on the Confirm Card and is saved
// only through the outbox, with one requestSync; every temporary file is removed; no signal or a problem keeps Type a tap away.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { __permission as micPermission, __recorder, __resetAudio, getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from "@/__mocks__/expo-audio";
import { __clipboard, getStringAsync } from "@/__mocks__/expo-clipboard";
import { __manipulator, __resetManipulator, SaveFormat } from "@/__mocks__/expo-image-manipulator";
import { __permission as cameraPermission, __picker, __resetPicker, getCameraPermissionsAsync, launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from "@/__mocks__/expo-image-picker";
import { Linking } from "react-native";

import { __resetSavedStore } from "@/components/home/saved-store";
import { __clearAllDrafts } from "@/components/ui/sheet";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { captureCopyEnglish } from "@/lib/messages-native/capture-copy";
import type { PennyPlanDb } from "@/lib/offline-sync/db";
import { ApiProblem } from "@/lib/query/api-problem";
import { openTestDiary, peek } from "@/test/diary";
import { files, resetFiles } from "@/test/fake-files";

import { capture, fakeApi, goodDay, settleScreens, wrap } from "./home-harness";

const mockApi = fakeApi();
const mockDiary: { db: PennyPlanDb | null } = { db: null };
const mockNet = { online: true };
const mockSendNow = jest.fn();
jest.mock("@/lib/offline-sync/runtime", () => ({
  getDb: async () => mockDiary.db,
  subscribeNetwork: (cb: (v: boolean) => void) => {
    cb(mockNet.online);
    return () => undefined;
  },
  sendNow: (...a: unknown[]) => mockSendNow(...a),
  startOfflineSync: jest.fn(() => () => undefined),
}));
jest.mock("expo-file-system", () => jest.requireActual<typeof import("@/test/fake-files")>("@/test/fake-files").fileSystem);
const mockRequestSync = jest.fn(async () => undefined);
jest.mock("@/lib/auth/phone", () => ({ ...jest.requireActual("@/lib/auth/phone"), requestSync: () => mockRequestSync() }));
// The upload door (multipart) is answered here; lib/query/upload.test.ts covers the real one.
const mockUpload = jest.fn();
jest.mock("@/lib/query/upload", () => ({ apiUpload: (...a: unknown[]) => mockUpload(...a) }));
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

let clock = 1_000_000;
let nowSpy: jest.SpyInstance;
const RECORDING = "file:///cache/Audio/note-1.m4a";
const PICKED = "file:///cache/ImagePicker/photo-1.jpg";
const SHRUNK = "file:///cache/ImageManipulator/shrunk-1.jpg";
let consentGranted = true;

beforeEach(async () => {
  for (const k of Object.keys(mockApi.routes)) delete mockApi.routes[k];
  mockApi.calls.length = 0;
  mockApi.setOffline(false);
  mockNet.online = true;
  mockDiary.db = await openTestDiary();
  mockBack.mockClear();
  mockParams.value = {};
  mockSendNow.mockReset();
  mockRequestSync.mockClear();
  mockUpload.mockReset();
  __clearAllDrafts();
  __resetSavedStore();
  __resetAudio();
  __resetPicker();
  __resetManipulator();
  resetFiles();
  __clipboard.text = "";
  __clipboard.fail = false;
  jest.clearAllMocks();
  goodDay(mockApi);
  consentGranted = true;
  mockApi.routes["GET /v1/me/consents"] = () => ({ status: 200, body: [{ purpose: "AI_PROCESSING", granted: consentGranted, recorded: consentGranted, version: "2026-10", at: null }] });
  mockApi.routes["PUT /v1/me/consents/AI_PROCESSING"] = () => {
    consentGranted = true;
    return { status: 200, body: { purpose: "AI_PROCESSING", granted: true, recorded: true, version: "2026-10", at: null } };
  };
  clock = 1_000_000;
  nowSpy = jest.spyOn(Date, "now").mockImplementation(() => clock);
  appended = jest.spyOn(FormData.prototype, "append");
});
afterEach(async () => {
  nowSpy.mockRestore();
  appended.mockRestore();
  jest.useRealTimers();
  await settleScreens();
  await mockDiary.db?.close().catch(() => undefined);
});

const press = async (testID: string) => fireEvent.press(await screen.findByTestId(testID));
const onlyEntry = async () => {
  const outbox = await peek.outbox(mockDiary.db!);
  expect(outbox).toHaveLength(1);
  return (await peek.entry(mockDiary.db!, outbox[0].entryId))!;
};
/** What a multipart form was given (before the test runtime's FormData turns a phone file into text). */
let appended: jest.SpyInstance;
const partOf = (field: string): unknown => appended.mock.calls.find((c) => c[0] === field)?.[1];
/** The file name a part was appended with (FormData.append's third argument). */
const nameOf = (field: string): unknown => appended.mock.calls.find((c) => c[0] === field)?.[2];
const openSpeak = async () => {
  mockParams.value = { tab: "speak" };
  await render(wrap(<Add />));
  return screen.findByTestId("speak-mic");
};
const startRecording = async () => {
  micPermission.now = { granted: true, canAskAgain: true, status: "granted" };
  await openSpeak();
  await press("speak-mic");
  await screen.findByText(homeCopyEnglish.listening("0:00"));
};
const voiceReading = () => capture({ note: "rice for market" }, { channel: "VOICE", transcript: "I buy rice 4500 for market" });

describe("Speak: the microphone permission", () => {
  it("is not asked on opening; the first tap asks once, then records", async () => {
    await openSpeak();
    expect(getRecordingPermissionsAsync).not.toHaveBeenCalled();
    expect(screen.getByText(captureCopyEnglish.speakIdle)).toBeTruthy();
    await press("speak-mic");
    expect(await screen.findByText(homeCopyEnglish.listening("0:00"))).toBeTruthy();
    expect(requestRecordingPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(__recorder.calls).toEqual(["prepare", "record"]);
  });

  it("a no this time: says why the mic is needed, records nothing, and Type is one tap away", async () => {
    micPermission.afterAsk = { granted: false, canAskAgain: true, status: "denied" };
    await openSpeak();
    await press("speak-mic");
    expect(await screen.findByText(captureCopyEnglish.micAsk)).toBeTruthy();
    expect(__recorder.record).not.toHaveBeenCalled();
    expect(screen.queryByTestId("capture-open-settings")).toBeNull();
    await press("capture-type-instead");
    expect(await screen.findByTestId("add-text")).toBeTruthy();
  });

  it("turned off for good: explains, opens the phone's settings, and never shows the system question", async () => {
    micPermission.now = { granted: false, canAskAgain: false, status: "denied" };
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    await openSpeak();
    await press("speak-mic");
    expect(await screen.findByText(captureCopyEnglish.micOff)).toBeTruthy();
    expect(requestRecordingPermissionsAsync).not.toHaveBeenCalled();
    await press("capture-open-settings");
    expect(openSettings).toHaveBeenCalledTimes(1);
    openSettings.mockRestore();
  });
});

describe("Speak: recording", () => {
  it("Done: sent as a small m4a, the Confirm Card shows what was heard, Save goes through the outbox with one requestSync, and the file is deleted", async () => {
    mockUpload.mockResolvedValue(voiceReading());
    await startRecording();
    clock += 4_200;
    await press("speak-done");
    const card = await screen.findByTestId("confirm-card");
    expect(card).toBeTruthy();
    expect(screen.getByText(captureCopyEnglish.weHeard("I buy rice 4500 for market"))).toBeTruthy();
    expect(mockUpload).toHaveBeenCalledTimes(1);
    const [path] = mockUpload.mock.calls[0];
    expect(path).toBe("/v1/capture/voice");
    // a Blob read from the recording (Expo's fetch takes only Blobs in a form), sent as note.m4a
    expect(partOf("audio")).toBeInstanceOf(Blob);
    expect(partOf("audio")).toMatchObject({ uri: RECORDING });
    expect(nameOf("audio")).toBe("note.m4a");
    expect(files.deleted).toEqual([RECORDING]);
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0); // nothing saved before Save
    expect(mockRequestSync).not.toHaveBeenCalled();

    await press("confirm-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await onlyEntry()).toMatchObject({ amountKobo: 450000, categoryId: "cat_food", note: "rice for market", source: "VOICE", synced: false });
    expect(mockRequestSync).toHaveBeenCalledTimes(1);
    expect(mockSendNow).not.toHaveBeenCalled();
  });

  it("stops by itself at 0:20 and is sent", async () => {
    mockUpload.mockResolvedValue(voiceReading());
    jest.useFakeTimers({ doNotFake: ["Date", "setImmediate", "nextTick", "queueMicrotask"] });
    await startRecording();
    clock += 10_000;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(250);
    });
    expect(screen.getByText(homeCopyEnglish.listening("0:10"))).toBeTruthy();
    expect(mockUpload).not.toHaveBeenCalled();
    clock += 10_000;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(250);
    });
    jest.useRealTimers();
    await waitFor(() => expect(mockUpload).toHaveBeenCalledTimes(1));
    expect(__recorder.stop).toHaveBeenCalled();
    expect(await screen.findByTestId("confirm-card")).toBeTruthy();
  });

  it("Cancel: stops, deletes the recording, sends nothing", async () => {
    await startRecording();
    clock += 3_000;
    await press("speak-cancel");
    await waitFor(() => expect(files.deleted).toEqual([RECORDING]));
    expect(__recorder.stop).toHaveBeenCalled();
    expect(mockUpload).not.toHaveBeenCalled();
    expect(await screen.findByText(captureCopyEnglish.speakIdle)).toBeTruthy();
  });

  it("too short: says so, sends nothing, deletes the file", async () => {
    await startRecording();
    clock += 400;
    await press("speak-done");
    expect(await screen.findByText("That was very short")).toBeTruthy();
    expect(mockUpload).not.toHaveBeenCalled();
    expect(files.deleted).toEqual([RECORDING]);
  });

  it("closing the sheet mid-recording lets go of the microphone and deletes the file", async () => {
    micPermission.now = { granted: true, canAskAgain: true, status: "granted" };
    mockParams.value = { tab: "speak" };
    const view = await render(wrap(<Add />));
    await press("speak-mic");
    await screen.findByText(homeCopyEnglish.listening("0:00"));
    await view.unmount();
    await waitFor(() => expect(files.deleted).toEqual([RECORDING]));
    expect(__recorder.stop).toHaveBeenCalled();
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("the microphone won't start: a calm line and Type", async () => {
    micPermission.now = { granted: true, canAskAgain: true, status: "granted" };
    __recorder.failPrepare = true;
    await openSpeak();
    await press("speak-mic");
    expect(await screen.findByText(captureCopyEnglish.micTrouble)).toBeTruthy();
    expect(screen.getByTestId("capture-type-instead")).toBeTruthy();
  });
});

describe("Speak: no signal and problems", () => {
  it("no signal before recording: says so, asks nothing, records nothing; Type is a tap away", async () => {
    mockNet.online = false;
    await openSpeak();
    await press("speak-mic");
    expect(await screen.findByText(captureCopyEnglish.offlineRead)).toBeTruthy();
    expect(getRecordingPermissionsAsync).not.toHaveBeenCalled();
    expect(__recorder.record).not.toHaveBeenCalled();
    await press("capture-type-instead");
    expect(await screen.findByTestId("add-text")).toBeTruthy();
  });

  it("the upload can't get through: nothing half-saved, the recording deleted, Type offered", async () => {
    mockUpload.mockRejectedValue(new ApiProblem({ status: 0, offline: true }));
    await startRecording();
    clock += 3_000;
    await press("speak-done");
    expect(await screen.findByText(captureCopyEnglish.offlineRead)).toBeTruthy();
    expect(files.deleted).toEqual([RECORDING]);
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
    expect(screen.getByTestId("capture-type-instead")).toBeTruthy();
    expect(screen.queryByTestId("confirm-card")).toBeNull();
  });

  it("nothing heard: the API's words, and the mic can be tried again", async () => {
    mockUpload.mockRejectedValue(new ApiProblem({ status: 422, code: "UNPROCESSABLE", details: { reason: "NOTHING_HEARD" } }));
    await startRecording();
    clock += 3_000;
    await press("speak-done");
    expect(await screen.findByText("We didn't hear anything")).toBeTruthy();
    expect(screen.getByTestId("speak-mic").props.accessibilityState.disabled).toBe(false);
  });

  it("the AI question comes first, once: Not now records nothing; Allow is kept and then it records", async () => {
    consentGranted = false;
    micPermission.now = { granted: true, canAskAgain: true, status: "granted" };
    await openSpeak();
    await press("speak-mic");
    expect(await screen.findByTestId("ai-consent")).toBeTruthy();
    expect(__recorder.record).not.toHaveBeenCalled();
    await press("ai-consent-not-now");
    await waitFor(() => expect(screen.queryByTestId("ai-consent")).toBeNull());
    expect(__recorder.record).not.toHaveBeenCalled();

    await press("speak-mic");
    await press("ai-consent-allow");
    expect(await screen.findByText(homeCopyEnglish.listening("0:00"))).toBeTruthy();
    expect(mockApi.called("PUT /v1/me/consents/AI_PROCESSING")).toHaveLength(1);
  });
});

describe("Receipt", () => {
  const openReceipt = async () => {
    mockParams.value = { tab: "receipt" };
    await render(wrap(<Add />));
    return screen.findByTestId("receipt-take");
  };
  const receiptReading = () => capture({ note: "Mama Nkechi Stores", amountKobo: 560000, counterparty: "Mama Nkechi Stores" }, { channel: "RECEIPT" });

  it("Take a photo: camera asked only on the tap, shrunk to a 1600 px JPEG, read, saved through the outbox; both temporary files removed", async () => {
    mockUpload.mockResolvedValue(receiptReading());
    await openReceipt();
    expect(getCameraPermissionsAsync).not.toHaveBeenCalled();
    expect(screen.getByText(homeCopyEnglish.receiptHint)).toBeTruthy();
    await press("receipt-take");
    expect(await screen.findByTestId("confirm-card")).toBeTruthy();
    expect(requestCameraPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(launchCameraAsync).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ["images"], exif: false, base64: false }));
    expect(__manipulator.calls).toEqual([
      { op: "manipulate", arg: PICKED },
      { op: "resize", arg: { height: 1600 } },
      { op: "save", arg: { compress: 0.7, format: SaveFormat.JPEG } },
    ]);
    const [path] = mockUpload.mock.calls[0];
    expect(path).toBe("/v1/capture/receipt");
    expect(partOf("image")).toBeInstanceOf(Blob);
    expect(partOf("image")).toMatchObject({ uri: SHRUNK });
    expect(nameOf("image")).toBe("receipt.jpg");
    expect(files.deleted.sort()).toEqual([SHRUNK, PICKED].sort());

    await press("confirm-save");
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await onlyEntry()).toMatchObject({ amountKobo: 560000, source: "RECEIPT", counterparty: "Mama Nkechi Stores" });
    expect(mockRequestSync).toHaveBeenCalledTimes(1);
    expect(mockSendNow).not.toHaveBeenCalled();
  });

  it("camera turned off for good: explains and opens settings; choosing a photo still works with no camera permission", async () => {
    cameraPermission.now = { granted: false, canAskAgain: false, status: "denied" };
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    mockUpload.mockResolvedValue(receiptReading());
    await openReceipt();
    await press("receipt-take");
    expect(await screen.findByText(captureCopyEnglish.cameraOff)).toBeTruthy();
    expect(requestCameraPermissionsAsync).not.toHaveBeenCalled();
    expect(launchCameraAsync).not.toHaveBeenCalled();
    await press("capture-open-settings");
    expect(openSettings).toHaveBeenCalledTimes(1);
    openSettings.mockRestore();

    await press("receipt-choose");
    expect(await screen.findByTestId("confirm-card")).toBeTruthy();
    expect(launchImageLibraryAsync).toHaveBeenCalledTimes(1);
    expect(requestCameraPermissionsAsync).not.toHaveBeenCalled();
  });

  it("closing the camera is a choice: nothing is sent, nothing is said", async () => {
    __picker.next = { canceled: true, assets: null };
    await openReceipt();
    await press("receipt-choose");
    await waitFor(() => expect(launchImageLibraryAsync).toHaveBeenCalled());
    expect(mockUpload).not.toHaveBeenCalled();
    expect(screen.queryByTestId(/capture-problem/)).toBeNull();
    expect(screen.getByTestId("receipt-take").props.accessibilityState.disabled).toBe(false);
  });

  it("can't be read: the API's words, the photo deleted, Type offered, nothing saved", async () => {
    mockUpload.mockRejectedValue(new ApiProblem({ status: 422, code: "UNPROCESSABLE", details: { reason: "RECEIPT_UNREADABLE" } }));
    await openReceipt();
    await press("receipt-choose");
    expect(await screen.findByText("We couldn't read that receipt")).toBeTruthy();
    expect(files.deleted.sort()).toEqual([SHRUNK, PICKED].sort());
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0);
    await press("capture-type-instead");
    expect(await screen.findByTestId("add-text")).toBeTruthy();
  });

  it("no signal: said before the camera opens", async () => {
    mockNet.online = false;
    await openReceipt();
    await press("receipt-take");
    expect(await screen.findByText(captureCopyEnglish.offlineRead)).toBeTruthy();
    expect(launchCameraAsync).not.toHaveBeenCalled();
    expect(getCameraPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe("Paste alert: the one-tap Paste", () => {
  it("reads the clipboard only on the tap and fills the box", async () => {
    __clipboard.text = "GTBank Debit Amt: NGN4,500.00";
    mockParams.value = { tab: "paste" };
    await render(wrap(<Add />));
    await screen.findByTestId("add-paste-text");
    expect(getStringAsync).not.toHaveBeenCalled();
    await press("add-paste-button");
    await waitFor(() => expect(screen.getByTestId("add-paste-text").props.value).toBe("GTBank Debit Amt: NGN4,500.00"));
    expect(getStringAsync).toHaveBeenCalledTimes(1);
    expect(await peek.outboxCount(mockDiary.db!)).toBe(0); // nothing read or saved until Check it
  });

  it("an empty clipboard: a calm line, and the box keeps its words", async () => {
    mockParams.value = { tab: "paste" };
    await render(wrap(<Add />));
    await fireEvent.changeText(await screen.findByTestId("add-paste-text"), "Amt 300");
    await press("add-paste-button");
    expect(await screen.findByText(captureCopyEnglish.pasteEmpty)).toBeTruthy();
    expect(screen.getByTestId("add-paste-text").props.value).toBe("Amt 300");
  });

  it("the phone won't give the clipboard: says how to paste by hand", async () => {
    __clipboard.fail = true;
    mockParams.value = { tab: "paste" };
    await render(wrap(<Add />));
    await press("add-paste-button");
    expect(await screen.findByText(homeCopyEnglish.pasteBlocked)).toBeTruthy();
  });
});

describe("links into quick add", () => {
  it.each([
    ["speak", "speak-mic"],
    ["receipt", "receipt-take"],
    ["paste", "add-paste-text"],
    ["type", "add-text"],
  ])("/add?tab=%s opens that way", async (tab, testID) => {
    mockParams.value = { tab };
    await render(wrap(<Add />));
    expect(await screen.findByTestId(testID)).toBeTruthy();
    expect(screen.getByTestId(`add-how-${tab}`).props.accessibilityState.selected).toBe(true);
  });

  it("words pasted on the Penny Bar replace an earlier pasted draft; shared words never do", async () => {
    mockParams.value = { tab: "paste", text: "first" };
    const first = await render(wrap(<Add />));
    expect((await screen.findByTestId("add-paste-text")).props.value).toBe("first");
    await first.unmount();
    mockParams.value = { tab: "paste", text: "shared later" };
    const second = await render(wrap(<Add />));
    expect((await screen.findByTestId("add-paste-text")).props.value).toBe("first");
    await second.unmount();
    mockParams.value = { tab: "paste", text: "pasted now", from: "clipboard" };
    await render(wrap(<Add />));
    expect((await screen.findByTestId("add-paste-text")).props.value).toBe("pasted now");
  });
});
