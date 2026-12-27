// The capture helpers: permissions asked only on a tap, the photo shrunk under the API's limit with the temporary files
// removed, temp files outside the app's cache never touched, the clipboard read only when called, the recording settings.
import { __clipboard, getStringAsync } from "@/__mocks__/expo-clipboard";
import { __manipulator, __resetManipulator, SaveFormat } from "@/__mocks__/expo-image-manipulator";

import { readClipboard } from "./clipboard";
import { askOnTap } from "./permission";
import { JPEG_QUALITY, MAX_SIDE, MAX_UPLOAD_BYTES, PhotoError, resizeFor, shrinkPhoto, SMALL_QUALITY, SMALL_SIDE } from "./photo";
import { problemFromUpload, SlowRead, withWait } from "./problems";
import { removeTemp } from "./temp-files";
import { formatElapsed, isTooShort, MAX_SECONDS, MAX_VOICE_BYTES, RECORDING_OPTIONS, voiceFile } from "./voice";
import { ApiProblem } from "@/lib/query/api-problem";
import { files, resetFiles } from "@/test/fake-files";

jest.mock("expo-file-system", () => jest.requireActual<typeof import("@/test/fake-files")>("@/test/fake-files").fileSystem);

beforeEach(() => {
  resetFiles();
  __resetManipulator();
  __clipboard.text = "";
  __clipboard.fail = false;
  (getStringAsync as jest.Mock).mockClear();
});

describe("askOnTap", () => {
  const answer = (granted: boolean, canAskAgain: boolean) => async () => ({ granted, canAskAgain });

  it("already allowed: no question", async () => {
    const request = jest.fn(answer(true, true));
    expect(await askOnTap(answer(true, true), request)).toBe("granted");
    expect(request).not.toHaveBeenCalled();
  });
  it("never asked: asks once, and a yes is granted", async () => {
    const request = jest.fn(answer(true, true));
    expect(await askOnTap(answer(false, true), request)).toBe("granted");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("a no this time can be asked again next tap", async () => {
    expect(await askOnTap(answer(false, true), answer(false, true))).toBe("denied");
  });
  it("Android won't ask again: blocked, with no question", async () => {
    const request = jest.fn(answer(true, true));
    expect(await askOnTap(answer(false, false), request)).toBe("blocked");
    expect(request).not.toHaveBeenCalled();
    expect(await askOnTap(answer(false, true), answer(false, false))).toBe("blocked");
  });
});

describe("the receipt photo", () => {
  it("draws only the long side down to 1600 px, never bigger", () => {
    expect(resizeFor(3000, 4000)).toEqual({ height: MAX_SIDE });
    expect(resizeFor(4000, 3000)).toEqual({ width: MAX_SIDE });
    expect(resizeFor(800, 1200)).toBeNull();
  });

  it("is shrunk once to a 1600 px JPEG at 0.7, and the camera's original is removed", async () => {
    const photo = await shrinkPhoto({ uri: "file:///cache/ImagePicker/a.jpg", width: 3000, height: 4000 });
    expect(__manipulator.calls).toEqual([
      { op: "manipulate", arg: "file:///cache/ImagePicker/a.jpg" },
      { op: "resize", arg: { height: 1600 } },
      { op: "save", arg: { compress: JPEG_QUALITY, format: SaveFormat.JPEG } },
    ]);
    expect(JPEG_QUALITY).toBe(0.7);
    expect(photo).toMatchObject({ uri: "file:///cache/ImageManipulator/shrunk-1.jpg", name: "receipt.jpg", type: "image/jpeg", size: 300_000 });
    expect(files.deleted).toEqual(["file:///cache/ImagePicker/a.jpg"]);
  });

  it("still too big: tried once smaller, and the big copy is removed", async () => {
    files.sizes.set("file:///cache/ImageManipulator/shrunk-1.jpg", MAX_UPLOAD_BYTES + 1);
    const photo = await shrinkPhoto({ uri: "file:///cache/ImagePicker/a.jpg", width: 4000, height: 3000 });
    expect(__manipulator.calls.filter((c: { op: string }) => c.op !== "manipulate")).toEqual([
      { op: "resize", arg: { width: MAX_SIDE } },
      { op: "save", arg: { compress: JPEG_QUALITY, format: SaveFormat.JPEG } },
      { op: "resize", arg: { width: SMALL_SIDE } },
      { op: "save", arg: { compress: SMALL_QUALITY, format: SaveFormat.JPEG } },
    ]);
    expect(photo.uri).toBe("file:///cache/ImageManipulator/shrunk-2.jpg");
    expect(files.deleted).toEqual(["file:///cache/ImageManipulator/shrunk-1.jpg", "file:///cache/ImagePicker/a.jpg"]);
  });

  it("too big even then: 'too-big', with nothing left behind", async () => {
    files.sizes.set("file:///cache/ImageManipulator/shrunk-1.jpg", MAX_UPLOAD_BYTES + 1);
    files.sizes.set("file:///cache/ImageManipulator/shrunk-2.jpg", MAX_UPLOAD_BYTES + 1);
    await expect(shrinkPhoto({ uri: "file:///cache/ImagePicker/a.jpg", width: 4000, height: 3000 })).rejects.toMatchObject({ kind: "too-big" });
    expect(files.deleted.sort()).toEqual(["file:///cache/ImageManipulator/shrunk-1.jpg", "file:///cache/ImageManipulator/shrunk-2.jpg", "file:///cache/ImagePicker/a.jpg"]);
  });

  it("a file that can't be drawn is 'not-a-photo'", async () => {
    __manipulator.failRender = true;
    await expect(shrinkPhoto({ uri: "file:///cache/ImagePicker/a.heic", width: 10, height: 10 })).rejects.toBeInstanceOf(PhotoError);
    expect(files.deleted).toEqual(["file:///cache/ImagePicker/a.heic"]);
  });
});

describe("temporary files", () => {
  it("removes only files in the app's own cache", () => {
    removeTemp("file:///cache/Audio/a.m4a", "file:///storage/emulated/0/DCIM/photo.jpg", "file:///cache/../data/x", null, undefined);
    expect(files.deleted).toEqual(["file:///cache/Audio/a.m4a"]);
  });
  it("is safe to call twice", () => {
    removeTemp("file:///cache/Audio/a.m4a");
    removeTemp("file:///cache/Audio/a.m4a");
    expect(files.deleted).toEqual(["file:///cache/Audio/a.m4a"]);
  });
});

describe("the clipboard", () => {
  it("is read only when asked, trimmed and kept to 500 characters", async () => {
    expect(getStringAsync).not.toHaveBeenCalled();
    __clipboard.text = `  ${"a".repeat(600)}  `;
    const pasted = await readClipboard();
    expect(pasted).toEqual({ kind: "text", text: "a".repeat(500) });
    expect(getStringAsync).toHaveBeenCalledTimes(1);
  });
  it("empty or blank is 'empty'; a refusal is 'blocked'", async () => {
    __clipboard.text = "   ";
    expect(await readClipboard()).toEqual({ kind: "empty" });
    __clipboard.fail = true;
    expect(await readClipboard()).toEqual({ kind: "blocked" });
  });
});

describe("the voice note", () => {
  it("is AAC in an m4a, mono 16 kHz, small enough for 20 seconds on 3G and well under the API's 1.5 MB", () => {
    expect(RECORDING_OPTIONS).toMatchObject({ extension: ".m4a", sampleRate: 16_000, numberOfChannels: 1, bitRate: 32_000 });
    expect(RECORDING_OPTIONS.android).toMatchObject({ outputFormat: "mpeg4", audioEncoder: "aac", maxFileSize: MAX_VOICE_BYTES });
    expect((RECORDING_OPTIONS.bitRate / 8) * MAX_SECONDS).toBe(80_000);
    expect(MAX_VOICE_BYTES).toBeLessThan(1_500_000);
    expect(voiceFile("file:///cache/Audio/a.m4a")).toEqual({ uri: "file:///cache/Audio/a.m4a", name: "note.m4a", type: "audio/mp4" });
  });
  it("20 seconds at most, a second at least, the time as 0:07", () => {
    expect(MAX_SECONDS).toBe(20);
    expect(isTooShort(900)).toBe(true);
    expect(isTooShort(1000)).toBe(false);
    expect(formatElapsed(7)).toBe("0:07");
  });
});

describe("problems", () => {
  it("no signal and a slow read are their own kinds; consent asks; the API's reasons keep their words", () => {
    expect(problemFromUpload(new ApiProblem({ status: 0, offline: true }), "EN")).toEqual({ kind: "offline" });
    expect(problemFromUpload(new SlowRead(), "EN")).toEqual({ kind: "slow" });
    expect(problemFromUpload(new ApiProblem({ status: 403, code: "FORBIDDEN", details: { reason: "CONSENT_REQUIRED" } }), "EN")).toEqual({ kind: "consent" });
    expect(problemFromUpload(new ApiProblem({ status: 422, details: { reason: "NOTHING_HEARD" } }), "EN")).toMatchObject({ kind: "message", title: "We didn't hear anything" });
  });
  it("withWait gives up after the time and leaves no timer behind", async () => {
    jest.useFakeTimers();
    try {
      const slow = withWait(new Promise(() => undefined), 1000);
      jest.advanceTimersByTime(1000);
      await expect(slow).rejects.toBeInstanceOf(SlowRead);
      await expect(withWait(Promise.resolve(1), 1000)).resolves.toBe(1);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
