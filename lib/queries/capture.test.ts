import { sendReceipt, sendVoice } from "./capture";

// expo-file-system's File is a Blob on the phone; this stand-in is one too, and remembers where it reads from.
jest.mock("expo-file-system", () => ({
  File: class extends Blob {
    uri: string;
    constructor(uri: string) {
      super(["x"], { type: uri.endsWith(".jpg") ? "image/jpeg" : "audio/mp4" });
      this.uri = uri;
    }
  },
}));

const mockUpload = jest.fn(async (_path: string, _form: FormData) => ({}));
jest.mock("@/lib/query/upload", () => ({ apiUpload: (path: string, form: FormData) => mockUpload(path, form) }));

describe("capture uploads send real files (Expo's fetch only takes Blobs in a form)", () => {
  beforeEach(() => mockUpload.mockClear());

  it("a voice note goes as a Blob read from the recording, named note.m4a", async () => {
    await sendVoice({ uri: "file:///cache/Audio/a.m4a", name: "note.m4a", type: "audio/mp4" });
    const [path, form] = mockUpload.mock.calls[0];
    expect(path).toBe("/v1/capture/voice");
    const part = form.get("audio");
    expect(part).toBeInstanceOf(Blob);
    expect((part as File).name).toBe("note.m4a");
  });

  it("a receipt goes as a Blob under 'image', never the old { uri, name, type } object", async () => {
    await sendReceipt({ uri: "file:///cache/r.jpg", name: "receipt.jpg", type: "image/jpeg" });
    const [path, form] = mockUpload.mock.calls[0];
    expect(path).toBe("/v1/capture/receipt");
    const part = form.get("image");
    expect(part).toBeInstanceOf(Blob);
    expect((part as File).name).toBe("receipt.jpg");
  });
});
